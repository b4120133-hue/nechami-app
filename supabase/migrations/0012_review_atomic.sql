-- 0012: אישור / החזרה לתיקון = פעולה אחת. ההחלטה (שלב הפריט) וההערה של נחמי נשמרות יחד, או שלא נשמר כלום.
-- קודם: שתי פעולות נפרדות – אם השנייה נכשלה, הפריט כבר "אושר" אבל ההערה אבדה.
-- הפונקציה רצה בהרשאות של מי שקורא לה (security invoker): כל כללי ההרשאה הקיימים חלים (רק נחמי מאשרת ורושמת הערה).

create or replace function public.review_item(                                 -- אישור / החזרה של פריט אחד
  p_item uuid,                                                                   -- איזה פריט
  p_decision text,                                                               -- 'approved' / 'changes'
  p_note text,                                                                   -- ההערה (יכולה להיות ריקה)
  p_publish_to text[] default '{community}')                                     -- לאן מפרסמים (רק באישור)
returns text                                                                     -- השלב החדש של הפריט
language plpgsql security invoker set search_path = '' as $$                     -- בהרשאות הקורא, בלי חיפוש בסכמות אחרות
declare
  st text;                                                                       -- השלב החדש
  n int;                                                                         -- כמה שורות עודכנו
begin
  if not (select private.is_admin()) then                                        -- 🛡️ רק נחמי (מנהלת) מאשרת או מחזירה
    raise exception 'רק נחמי יכולה לאשר או להחזיר לתיקון' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'changes') then                              -- רק שתי החלטות אפשריות
    raise exception 'החלטה לא מוכרת';
  end if;
  st := case when p_decision = 'changes' then 'changes_requested'                -- הוחזר → חוזר לעורך
             when 'community' = any(coalesce(p_publish_to, '{}')) then 'published' -- אושר לקהילה → מפורסם
             else 'draft' end;                                                   -- אושר, לא לקהילה → נשמר בספרייה (פרטי)
  update public.items                                                            -- 1. השלב של הפריט
     set status = st::public.item_status,                                        -- השלב החדש
         published_to = case when p_decision = 'approved'
                             then coalesce(p_publish_to, '{}') else published_to end -- לאן פורסם (רק באישור)
   where id = p_item and status = 'pending_review';                              -- 🛡️ רק פריט שעדיין מחכה (לא מאשרים פעמיים)
  get diagnostics n = row_count;                                                 -- עודכן?
  if n = 0 then
    raise exception 'הפריט הזה כבר טופל או לא נמצא. מרעננים את המסך' using errcode = 'P0002';
  end if;
  insert into public.reviews (item_id, author, decision, note)                   -- 2. ההערה, באותה פעולה
  values (p_item, (select auth.uid()), p_decision, nullif(trim(coalesce(p_note, '')), ''));
  return st;                                                                     -- אם משהו נכשל – גם השלב חוזר אחורה (הכול או כלום)
end $$;
revoke all on function public.review_item(uuid, text, text, text[]) from public, anon; -- קהל: לא
grant execute on function public.review_item(uuid, text, text, text[]) to authenticated; -- צוות מחובר (והבדיקה למעלה מסננת לנחמי)
