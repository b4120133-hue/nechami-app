-- תיבת הקלוד של יודי (studio-inbox): לשרת אין גישה ישירה לטבלת הפריטים, ולכן שלוש פעולות מצומצמות – רק לשרת.
-- 1. האם הקובץ (לפי גודל מדויק) כבר באפליקציה  2. רישום קובץ חדש ב"למיון"  3. רשימת הקבצים לגיבוי

create or replace function public.inbox_dup(p_size bigint)
 returns table (id uuid, title text, status text)
 language sql stable security definer set search_path to ''
as $$
  select i.id, i.title, i.status::text from public.items i                  -- פריט קיים באותו גודל בדיוק
   where i.size_bytes = p_size and i.status <> 'archived' limit 1;          -- לא כולל מה שבזבל
$$;

create or replace function public.inbox_add_sort(p_title text, p_kind text, p_path text, p_thumb text,
                                                 p_mime text, p_size bigint, p_dur int, p_by uuid)
 returns uuid
 language plpgsql security definer set search_path to ''
as $$
declare v uuid;
begin
  insert into public.items (title, kind, corner_id, status, source, storage_path, thumb_path, mime,
                            size_bytes, duration_s, created_by, published_to)
  values (p_title, p_kind::public.item_kind, null, 'draft', 'sort', p_path, p_thumb, p_mime,
          p_size, p_dur, p_by, '{}')                                        -- טיוטה בלי פינה = "למיון"
  returning id into v;                                                      -- שגיאות (שם תפוס / כפילות) עוברות כמו שהן
  return v;
end $$;

create or replace function public.inbox_backup(p_since timestamptz)
 returns table (id uuid, title text, corner text, status text, mime text, size_bytes bigint,
                storage_path text, created_at timestamptz, updated_at timestamptz)
 language sql stable security definer set search_path to ''
as $$
  select i.id, i.title, coalesce(c.title, 'למיון'), i.status::text, i.mime, i.size_bytes,
         i.storage_path, i.created_at, i.updated_at
    from public.items i left join public.corners c on c.id = i.corner_id     -- שם הפינה לתיקייה
   where i.status <> 'archived' and i.storage_path is not null and i.updated_at >= p_since
   order by i.created_at limit 2000;                                         -- כל מה שבאפליקציה (בלי הזבל)
$$;

revoke all on function public.inbox_dup(bigint) from public, anon, authenticated;            -- 🛡️ רק השרת
revoke all on function public.inbox_add_sort(text, text, text, text, text, bigint, int, uuid) from public, anon, authenticated;
revoke all on function public.inbox_backup(timestamptz) from public, anon, authenticated;
grant execute on function public.inbox_dup(bigint) to service_role;
grant execute on function public.inbox_add_sort(text, text, text, text, text, bigint, int, uuid) to service_role;
grant execute on function public.inbox_backup(timestamptz) to service_role;

-- הגרסה שבשרת עדיין פונה לטבלה ישירות (העלאת הגרסה החדשה נכשלה בניתוקים) – הרשאה מינימלית לשרת בלבד, כדי שההעלאה תעבוד כבר עכשיו
grant select, insert on public.items to service_role;                       -- בדיקת כפילות + רישום ב"למיון"
grant select on public.corners to service_role;                             -- שם הפינה ברשימת הגיבוי
