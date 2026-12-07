-- =====================================================================
-- 0003 · הקשחה וביצועים (לפי בדיקת היועץ של Supabase)
-- =====================================================================

-- ---------- 1. פונקציות הבדיקה עוברות לאזור פרטי (לא נגיש מהאינטרנט) ----------
create schema if not exists private;                                       -- אזור פרטי – ה-API לא חושף אותו
grant usage on schema private to anon, authenticated;                      -- ההרשאות במסד עדיין יכולות להשתמש בו

create or replace function private.is_staff() returns boolean              -- "האם המחובר מהצוות?"
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid())) -- בודק ברשימת הצוות
$$;
create or replace function private.is_admin() returns boolean              -- "האם המחובר מנהל?"
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and role = 'admin') -- צוות + מנהלת
$$;
revoke all on function private.is_staff(), private.is_admin() from public; -- סוגרים לכולם...
grant execute on function private.is_staff(), private.is_admin() to anon, authenticated; -- ...ופותחים רק לבדיקות ההרשאה

-- ---------- 2. כללי הרשאה מחדש: מהירים (auth.uid נבדק פעם אחת) ובלי כפילויות ----------
drop policy staff_read on staff;  drop policy staff_admin on staff;                         -- מוחקים את הישנים
create policy staff_select on staff for select
  using (user_id = (select auth.uid()) or (select private.is_admin()));     -- רואים את עצמך; מנהל רואה הכול
create policy staff_insert on staff for insert with check ((select private.is_admin())); -- רק מנהל מוסיף
create policy staff_update on staff for update using ((select private.is_admin())) with check ((select private.is_admin())); -- רק מנהל משנה
create policy staff_delete on staff for delete using ((select private.is_admin()));       -- רק מנהל מסיר

drop policy corners_read on corners;  drop policy corners_write on corners;
create policy corners_select on corners for select
  using (is_public or (select private.is_staff()));                         -- קהל: ציבוריות; צוות: הכול
create policy corners_insert on corners for insert with check ((select private.is_admin())); -- רק מנהלת פותחת
create policy corners_update on corners for update using ((select private.is_admin())) with check ((select private.is_admin())); -- רק מנהלת משנה
create policy corners_delete on corners for delete using ((select private.is_admin()));    -- רק מנהלת מוחקת

drop policy advertisers_read on advertisers;  drop policy advertisers_write on advertisers;
create policy advertisers_select on advertisers for select using (true);   -- שם מפרסם גלוי לכולם
create policy advertisers_insert on advertisers for insert with check ((select private.is_staff())); -- צוות מוסיף
create policy advertisers_update on advertisers for update using ((select private.is_staff())) with check ((select private.is_staff())); -- צוות מתקן
create policy advertisers_delete on advertisers for delete using ((select private.is_admin())); -- רק מנהלת מוחקת

drop policy items_public_read on items;  drop policy items_staff_read on items;
drop policy items_insert on items;  drop policy items_admin_update on items;
drop policy items_editor_update on items;  drop policy items_admin_delete on items;
create policy items_select on items for select using (                     -- כלל קריאה אחד:
  (select private.is_staff())                                               -- צוות רואה הכול
  or (status = 'published'                                                  -- קהל: רק מפורסם
      and exists (select 1 from corners c where c.id = corner_id and c.is_public))); -- ובפינה ציבורית
create policy items_insert on items for insert with check (
  (select private.is_staff())                                               -- רק צוות מעלה
  and created_by = (select auth.uid())                                      -- על שמו
  and ((select private.is_admin()) or status in ('draft', 'pending_review'))); -- עורך לא מפרסם ישירות
create policy items_update on items for update                             -- כלל עדכון אחד:
  using ((select private.is_admin())                                        -- מנהלת – הכול
         or (created_by = (select auth.uid()) and (select private.is_staff())  -- עורך – רק את שלו
             and status in ('draft', 'pending_review', 'changes_requested'))) -- ורק לפני פרסום
  with check ((select private.is_admin())                                   -- מנהלת – כל סטטוס
              or status in ('draft', 'pending_review', 'changes_requested')); -- עורך – לא יכול לפרסם
create policy items_delete on items for delete using ((select private.is_admin())); -- מחיקה – רק מנהלת

drop policy reviews_read on reviews;  drop policy reviews_write on reviews;
create policy reviews_select on reviews for select using ((select private.is_staff())); -- צוות רואה הערות
create policy reviews_insert on reviews for insert
  with check ((select private.is_staff()) and author = (select auth.uid())); -- הערה רק בשמך

drop policy ad_requests_admin on ad_requests;  drop policy ad_requests_admin_upd on ad_requests;
create policy ad_requests_select on ad_requests for select using ((select private.is_admin())); -- רק מנהלת קוראת
create policy ad_requests_update on ad_requests for update
  using ((select private.is_admin())) with check ((select private.is_admin())); -- רק מנהלת מסמנת "טופל"

drop policy activity_read on activity;  drop policy activity_write on activity;
create policy activity_select on activity for select using ((select private.is_staff())); -- צוות רואה יומן
create policy activity_insert on activity for insert
  with check ((select private.is_staff()) and actor = (select auth.uid())); -- רושמים רק בשמך

drop policy thumbs_staff_write on storage.objects;  drop policy thumbs_staff_update on storage.objects;
create policy thumbs_staff_write on storage.objects for insert to authenticated
  with check (bucket_id = 'thumbs' and (select private.is_staff()));        -- רק צוות מעלה תמונות ממוזערות
create policy thumbs_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'thumbs' and (select private.is_staff()));             -- רק צוות מחליף

drop function public.is_staff();  drop function public.is_admin();          -- הגרסאות הציבוריות כבר לא בשימוש

-- ---------- 3. תיקונים קטנים ----------
alter function public.touch_item() set search_path = '';                    -- פונקציה סגורה לשינויי סביבה
create schema if not exists extensions;                                     -- אזור לתוספים
alter extension pg_trgm set schema extensions;                              -- תוסף החיפוש יוצא מהאזור הציבורי
revoke execute on function public.rls_auto_enable() from anon, authenticated, public; -- פונקציית מערכת – לא לקהל

-- ---------- 4. אינדקסים לקישורים בין טבלאות (מחיקות/סינונים מהירים) ----------
create index if not exists corners_parent     on corners (parent_id);       -- פינות-משנה
create index if not exists items_advertiser   on items (advertiser_id);     -- פריטים לפי מפרסם
create index if not exists items_creator      on items (created_by);        -- פריטים לפי מעלה
create index if not exists reviews_author_ix  on reviews (author);          -- הערות לפי כותב
create index if not exists activity_actor_ix  on activity (actor);          -- יומן לפי אדם
create index if not exists activity_item_ix   on activity (item_id);        -- יומן לפי פריט
