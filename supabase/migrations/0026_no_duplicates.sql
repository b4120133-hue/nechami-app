-- מניעת כפילויות, פשוט:
-- 1. פרסום גרסה "(תבנית)" או פרסום חוזר של אותו קובץ באותו שם → הגרסה הקודמת שבקהל עוברת לזבל ("הוסר", אפשר להחזיר).
-- 2. העלאה של אותו קובץ בדיוק (אותו שם ואותו גודל) כשכבר יש אחד פעיל → נחסמת עם הודעה ברורה.
create or replace function private.replace_older_on_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  base text := regexp_replace(new.title, ' \(תבנית\)$', '');                  -- השם בלי "(תבנית)"
begin
  if new.status <> 'published' then return new; end if;                       -- רק כשמתפרסם
  if tg_op = 'UPDATE' and old.status = 'published' then return new; end if;    -- כבר היה בקהל
  update public.items set status = 'archived'                                 -- הקודם יורד לזבל
   where id <> new.id and status = 'published'                                -- לא הפריט עצמו, רק מה שבקהל
     and ( (base <> new.title and title = base)                               -- המקורי של גרסת התבנית
        or (title = new.title and size_bytes is not distinct from new.size_bytes and new.size_bytes is not null) ); -- אותו קובץ באותו שם
  return new;
end $$;

drop trigger if exists items_replace_older on public.items;                   -- (התקנה חוזרת)
create trigger items_replace_older after insert or update of status on public.items
  for each row execute function private.replace_older_on_publish();           -- אחרי כל פרסום

create or replace function private.block_duplicate_upload()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.size_bytes is null then return new; end if;                          -- בלי גודל (קישור/טקסט) – לא בודקים
  if exists (select 1 from public.items                                       -- יש כבר פריט פעיל זהה?
              where title = new.title and size_bytes = new.size_bytes and status <> 'archived') then
    raise exception 'הקובץ הזה כבר נמצא באפליקציה, באותו שם. אין צורך להעלות שוב' using errcode = 'P0003'; -- נחסם
  end if;
  return new;
end $$;

drop trigger if exists items_block_duplicate on public.items;                 -- (התקנה חוזרת)
create trigger items_block_duplicate before insert on public.items
  for each row execute function private.block_duplicate_upload();            -- לפני כל העלאה
