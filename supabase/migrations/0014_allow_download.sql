-- 0014: "מותר להוריד" לכל פריט. ברירת המחדל: אסור – הקהל צופה באפליקציה ולא שומר את הסרטון לטלפון / למחשב (בקשה של יודי, 8.12).
-- נחמי מחליטה לכל פריט (בספרייה ← עריכה). כשמותר – מופיע לקהל כפתור "לשמור בטלפון".
-- הערה כנה: זה חוסם את כפתורי ההורדה והשמירה של הדפדפן, לא צילום מסך / הקלטת מסך (את זה אף אפליקציה לא יכולה לחסום).

alter table public.items add column if not exists allow_download boolean not null default false; -- ברירת מחדל: אסור להוריד

create or replace function private.items_download_guard() returns trigger    -- 🛡️ רק נחמי (מנהלת) קובעת אם מותר להוריד
  language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or (select private.is_admin()) then return new; end if; -- שרת / סקריפט, או נחמי – מותר
  if tg_op = 'INSERT' then new.allow_download := false;                          -- עורך שמעלה – תמיד מתחיל "אסור"
  elsif new.allow_download is distinct from old.allow_download then             -- עורך שמנסה לשנות
    raise exception 'רק נחמי יכולה לקבוע אם מותר להוריד';
  end if;
  return new;
end $$;
revoke all on function private.items_download_guard() from public;            -- רק כטריגר
drop trigger if exists items_download_guard on public.items;                   -- (הרצה חוזרת)
create trigger items_download_guard before insert or update on public.items
  for each row execute function private.items_download_guard();
