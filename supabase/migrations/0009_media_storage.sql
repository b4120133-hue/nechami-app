-- 0009: הקבצים עצמם (סרטונים, תמונות, PDF) עוברים מגוגל דרייב לאחסון של Supabase – הכול במקום אחד, בלי כניסה לגוגל.
-- (0008 שמור לטיוטת "נחמית" שעוד לא הוחלה.)
-- העיקרון: דלי פרטי אחד ("media"). מי שמותר לו לראות את הפריט במסד – מותר לו לקבל קישור זמני (חתום) לקובץ.
--   צוות: כל הקבצים. קהל: רק קבצים של פריט מפורסם, בתוקף ובפינה ציבורית (בדיוק מה שכלל הקריאה של items כבר מסנן).
--   פרסום / הורדה / החזרה לספרייה = שינוי שלב במסד בלבד. הקובץ לא זז, והקהל מפסיק (או מתחיל) לקבל קישור מיד.
-- פריטים ישנים שעדיין בדרייב (drive_file_id) ממשיכים לעבוד כמו קודם, עד שהקובץ שלהם מועבר.

-- ---------- 1. איפה הקובץ שמור ----------
alter table public.items add column if not exists storage_path text;            -- הנתיב בדלי media (ריק = עדיין בדרייב)
create unique index if not exists items_storage_path_key                         -- 🛡️ אותו קובץ לא משויך לשני פריטים
  on public.items (storage_path) where storage_path is not null;

-- ---------- 2. הדלי ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800,                                       -- פרטי; עד 50MB לקובץ (התקרה של התוכנית החינמית)
        array['video/*', 'image/*', 'application/pdf'])                          -- רק סרטונים, תמונות ו-PDF
on conflict (id) do update set public = false,                                    -- הרצה חוזרת: מעדכנים בלי לשכפל
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------- 3. מי רואה (מי יכול לבקש קישור חתום) ----------
drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'media' and (
    (select private.is_staff())                                                   -- צוות: הכול
    or exists (select 1 from public.items i where i.storage_path = objects.name))); -- כל השאר: רק אם הפריט גלוי להם (כלל הקריאה של items מסנן)

-- ---------- 4. מי מעלה: צוות בלבד, ורק לתיקייה שלו ({מזהה המשתמש}/...) ----------
drop policy if exists media_insert on storage.objects;
create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (select private.is_staff())
              and (storage.foldername(name))[1] = (select auth.uid())::text);    -- עורך לא כותב לתיקייה של אחר

-- ---------- 5. מי מוחק: נחמי – הכול; איש צוות – רק קובץ שלו שעוד לא שויך לפריט (ניקוי אחרי העלאה שנכשלה) ----------
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (
    (select private.is_admin())
    or ((select private.is_staff())
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and not exists (select 1 from public.items i where i.storage_path = objects.name))));

-- ---------- 6. עורך: לא מחליף קובץ, ולא מצרף קובץ של מישהו אחר ----------
create or replace function private.items_editor_guard() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or (select private.is_admin()) then return new; end if; -- שרת/סקריפט העברה, או נחמי – מותר
  if tg_op = 'UPDATE' and (new.drive_file_id is distinct from old.drive_file_id
                           or new.storage_path is distinct from old.storage_path) then
    raise exception 'רק נחמי יכולה להחליף את הקובץ';
  end if;
  if tg_op = 'INSERT' and new.storage_path is not null
     and split_part(new.storage_path, '/', 1) <> (select auth.uid())::text then   -- קובץ מתיקייה של מישהו אחר
    raise exception 'אפשר לצרף רק קובץ שהעלית בעצמך';
  end if;
  return new;
end $$;
drop trigger if exists items_editor_guard on public.items;
create trigger items_editor_guard before insert or update on public.items
  for each row execute function private.items_editor_guard();

-- ---------- 7. מחיקת תמונה ממוזערת (ניקוי) – רק נחמי ----------
drop policy if exists thumbs_admin_delete on storage.objects;
create policy thumbs_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'thumbs' and (select private.is_admin()));
drop policy if exists thumbs_staff_read on storage.objects;                    -- מחיקה דרך האפליקציה דורשת גם "לראות" את הרשומה
create policy thumbs_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'thumbs' and (select private.is_staff()));                 -- (התמונות עצמן ציבוריות ממילא בכתובת הציבורית)
