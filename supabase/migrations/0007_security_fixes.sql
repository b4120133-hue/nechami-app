-- =====================================================================
-- 0007 · תיקונים מבדיקת האבטחה והבאגים (8.12 בלילה)
-- כל סעיף: מה הבעיה במשפט, ומה התיקון.
-- =====================================================================

-- ---------- 1. מצטרפים לצוות רק אחרי אימות המייל ----------
-- בעיה: כל מי שפותח חשבון עם מייל של מוזמן (גם בלי לאמת אותו) הפך לצוות מיד.
create or replace function private.join_staff() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then return new; end if;                    -- מייל לא מאומת → עוד לא צוות
  insert into public.staff (user_id, display_name, role, can_crm)
  select new.id, i.display_name, i.role, i.can_crm from public.staff_invites i
  where i.email = lower(new.email)                                              -- רק מי שהוזמן
  on conflict (user_id) do update set role = excluded.role, can_crm = excluded.can_crm, display_name = excluded.display_name; -- ההזמנה קובעת
  return new;
end $$;
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users -- כשהמייל מאומת (לחיצה על קישור הכניסה)
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.join_staff();

-- ---------- 2. "צוות": הוספה מחדש עובדת, והסרה מנתקת מיד ----------
-- בעיה: מי שהוסר והוסף שוב לא חזר לצוות; ומי שהוסר נשאר מחובר בטלפון.
create or replace function private.sync_staff() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('DELETE', 'UPDATE') and (tg_op = 'DELETE' or old.email <> new.email) then -- הוסר (או שהמייל הוחלף)
    delete from public.staff s using auth.users u where s.user_id = u.id and lower(u.email) = old.email; -- בלי הרשאות
    delete from auth.sessions se using auth.users u where se.user_id = u.id and lower(u.email) = old.email; -- ומנותק מכל הטלפונים
    if tg_op = 'DELETE' then return old; end if;
  end if;
  insert into public.staff (user_id, display_name, role, can_crm)               -- נוסף / שונה → מעודכן מיד אצל מי שכבר יש לו חשבון מאומת
  select u.id, new.display_name, new.role, new.can_crm from auth.users u
  where lower(u.email) = new.email and u.email_confirmed_at is not null
  on conflict (user_id) do update set role = excluded.role, can_crm = excluded.can_crm, display_name = excluded.display_name;
  return new;
end $$;
drop trigger if exists staff_invites_sync on staff_invites;
create trigger staff_invites_sync after insert or update or delete on staff_invites
  for each row execute function private.sync_staff();

-- ---------- 3. תמונות מהטפסים (כולל שידוכים) – רק נחמי ----------
drop policy if exists reqphotos_select on storage.objects;
create policy reqphotos_select on storage.objects for select to authenticated
  using (bucket_id = 'request-photos' and (select private.is_admin()));        -- כמו הבקשות עצמן

-- ---------- 4. טופסי הקהל: אי אפשר לזייף שעה ולעקוף את ההגנה מהצפה ----------
create or replace function private.requests_guard() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare il timestamp := now() at time zone 'Asia/Jerusalem';                    -- השעה עכשיו בישראל
        cut timestamp;                                                          -- רביעי 17:00 של השבוע
begin
  new.created_at := now(); new.status := 'new'; new.handled_by := null;         -- השרת קובע – לא השולח
  if exists (select 1 from public.requests where phone = new.phone and kind = new.kind
             and created_at > now() - interval '2 minutes') then                -- אותו טלפון, אותו טופס, תוך 2 דקות
    raise exception 'הבקשה כבר נשלחה. אפשר לשלוח שוב בעוד כמה דקות';
  end if;
  if (select count(*) from public.requests where created_at > now() - interval '1 minute') >= 40 then -- הצפה כללית
    raise exception 'יותר מדי בקשות כרגע, נסו שוב בעוד דקה';
  end if;
  if new.kind = 'shabbat_kit' then                                              -- ערכת שבת:
    cut := date_trunc('day', il) + ((3 - extract(dow from il)::int + 7) % 7) * interval '1 day' + interval '17 hours'; -- רביעי הקרוב 17:00
    new.for_shabbat := (cut::date + 3);                                         -- השבת שאחרי אותו רביעי
    if il > cut then new.for_shabbat := new.for_shabbat + 7; end if;            -- אחרי 17:00 ברביעי → לשבת הבאה
  end if;
  return new;
end $$;

-- ---------- 5. עורך: רק את שלו, בלי להחליף קובץ או בעלים, ובלי "הערות של נחמי" ----------
drop policy if exists items_update on items;
create policy items_update on items for update
  using ((select private.is_admin())
         or (created_by = (select auth.uid()) and (select private.is_staff())
             and status in ('draft', 'pending_review', 'changes_requested')))
  with check ((select private.is_admin())
              or (created_by = (select auth.uid())                              -- נשאר שלו
                  and status in ('draft', 'pending_review', 'changes_requested'))); -- ולא מפורסם
create or replace function private.items_editor_guard() returns trigger         -- עורך לא מחליף את הקובץ בדרייב
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) and new.drive_file_id is distinct from old.drive_file_id then
    raise exception 'רק נחמי יכולה להחליף את הקובץ';
  end if;
  return new;
end $$;
drop trigger if exists items_editor_guard on items;
create trigger items_editor_guard before update on items
  for each row execute function private.items_editor_guard();
drop policy if exists reviews_insert on reviews;
create policy reviews_insert on reviews for insert
  with check ((select private.is_admin()) and author = (select auth.uid()));   -- הערות אישור – רק נחמי

-- ---------- 6. תאריך פרסום נכון ----------
-- בעיה: מה שנחמי מפרסמת ישר מ"להעלות" נשאר בלי תאריך (תקוע בראש הרשימה); פרסום מחדש שמר תאריך ישן.
create or replace function public.touch_item() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();                                                      -- "שינוי אחרון"
  if new.status = 'published' then
    if tg_op = 'INSERT' then new.published_at := coalesce(new.published_at, now()); -- חדש: עכשיו (או התאריך מההעברה)
    elsif old.status is distinct from 'published' then new.published_at := now(); -- פורסם (שוב) → עכשיו, עולה ל"חדש"
    end if;
  end if;
  return new;
end $$;
drop trigger if exists items_touch on items;
create trigger items_touch before insert or update on items
  for each row execute function public.touch_item();
update items set published_at = coalesce(created_at, now()) where status = 'published' and published_at is null; -- מה שכבר נתקע

-- ---------- 7. קבצי ניהול הלקוחות: אפשר למחוק ----------
drop policy if exists crm_files_delete on storage.objects;
create policy crm_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'crm-files' and (select private.can_crm()));
