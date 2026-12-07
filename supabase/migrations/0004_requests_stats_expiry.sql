-- =====================================================================
-- 0004 · פרסום עם תאריך סיום, ספירת צפיות, כל הטפסים לקהל, כניסת צוות
-- =====================================================================

-- ---------- 1. פרסום עם תאריך סיום + לאן פורסם ----------
alter table items add column expires_at   timestamptz;                          -- עד מתי הפריט מוצג (לפרסומים בתשלום); ריק = תמיד
alter table items add column published_to text[] not null default '{}';        -- לאן פורסם: community / facebook / instagram / status
create index items_expiry on items (expires_at) where expires_at is not null;   -- מציאה מהירה של פרסומים שפג תוקפם

drop policy items_select on items;                                              -- מחליפים את כלל הקריאה...
create policy items_select on items for select using (
  (select private.is_staff())                                                   -- צוות רואה הכול
  or (status = 'published'                                                      -- קהל: רק מפורסם
      and (expires_at is null or expires_at > now())                            -- ...שעוד לא פג תוקפו
      and exists (select 1 from corners c where c.id = corner_id and c.is_public))); -- ...ובפינה ציבורית

-- ---------- 2. כל הטפסים לקהל בטבלה אחת ----------
drop table ad_requests;                                                         -- הטבלה הישנה (ריקה) מוחלפת בטבלה כללית

create table requests (
  id          uuid primary key default gen_random_uuid(),                       -- מזהה פנימי
  kind        text not null check (kind in (                                    -- איזה טופס:
                'business_ad',                                                  --   פרסום לעסקים (חבילות)
                'yad2_paid',                                                    --   יד 2 מעל 5,000 (בתשלום)
                'yad2_free',                                                    --   יד 2 עד 5,000 (חינם)
                'shidduch',                                                     --   מודעת שידוכים
                'lost', 'found',                                                --   אבידה: נאבד / נמצא
                'shabbat_kit',                                                  --   ערכת שבת ממטבח החסד
                'volunteer')),                                                  --   התנדבות למטבח החסד
  name        text not null check (length(trim(name)) between 2 and 80),        -- שם הפונה
  phone       text not null check (phone ~ '^[0-9+\- ]{9,15}$'),                -- טלפון תקין בלבד
  data        jsonb not null default '{}'                                       -- שאר השדות של הטופס
              check (pg_column_size(data) < 8000),                              --   מוגבל בגודל (נגד הצפה)
  photo_path  text check (photo_path is null or photo_path like 'req/%'),       -- תמונה שצורפה (באחסון הסגור)
  for_shabbat date,                                                             -- לערכת שבת: לאיזו שבת (מחושב אוטומטית)
  status      text not null default 'new' check (status in ('new', 'handled', 'spam')), -- מצב טיפול
  handled_by  uuid references auth.users on delete set null,                    -- מי טיפל
  created_at  timestamptz not null default now()                                -- מתי נשלח
);
create index requests_inbox on requests (status, created_at desc);              -- תיבת הבקשות: חדשות קודם
create index requests_handler on requests (handled_by);                         -- קישור למטפל (לפי בדיקת הביצועים)

create or replace function private.requests_guard() returns trigger             -- בדיקות לפני שמירת בקשה:
  language plpgsql security definer set search_path = '' as $$
declare il timestamp := now() at time zone 'Asia/Jerusalem';                    -- השעה עכשיו בישראל
        cut timestamp;                                                          -- רביעי 17:00 של השבוע
begin
  if (select count(*) from public.requests                                      -- הגנה מהצפה: יותר מ-20 בקשות
      where created_at > now() - interval '1 minute') >= 20 then                -- בדקה אחת מכל העולם...
    raise exception 'יותר מדי בקשות כרגע, נסו שוב בעוד דקה';                    -- ...נחסמות לרגע
  end if;
  if new.kind = 'shabbat_kit' then                                              -- ערכת שבת:
    cut := date_trunc('day', il) + ((3 - extract(dow from il)::int + 7) % 7) * interval '1 day' + interval '17 hours'; -- רביעי הקרוב 17:00
    new.for_shabbat := (cut::date + 3);                                         -- השבת שאחרי אותו רביעי
    if il > cut then new.for_shabbat := new.for_shabbat + 7; end if;            -- אחרי 17:00 ברביעי → לשבת הבאה
  end if;
  return new;
end $$;
create trigger requests_guard before insert on requests
  for each row execute function private.requests_guard();                       -- רץ על כל בקשה חדשה

alter table requests enable row level security;                                 -- הרשאות פעילות
grant insert on requests to anon, authenticated;                                -- כולם יכולים לשלוח
grant select, update, delete on requests to authenticated;                      -- צוות מנהל (מוגבל בכללים למטה)
create policy requests_insert on requests for insert to anon, authenticated
  with check (status = 'new' and handled_by is null);                           -- שולחים רק בקשה חדשה, בלי לזייף טיפול
create policy requests_select on requests for select using ((select private.is_admin())); -- רק נחמי קוראת
create policy requests_update on requests for update
  using ((select private.is_admin())) with check ((select private.is_admin())); -- רק נחמי מסמנת "טופל"
create policy requests_delete on requests for delete using ((select private.is_admin())); -- רק נחמי מוחקת

-- ---------- 3. תמונות מהטפסים: אחסון סגור ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('request-photos', 'request-photos', false, 5242880,                     -- סגור, עד 5MB
        array['image/jpeg', 'image/png', 'image/webp'])                         -- רק תמונות
on conflict (id) do nothing;
create policy reqphotos_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'request-photos' and name like 'req/%');              -- כולם מעלים, רק לתיקייה req
create policy reqphotos_select on storage.objects for select to authenticated
  using (bucket_id = 'request-photos' and (select private.is_staff()));         -- רק הצוות רואה

-- ---------- 4. ספירת כניסות וצפיות ----------
create table daily_stats (
  day     date not null,                                                        -- יום (שעון ישראל)
  item_id uuid references items on delete cascade,                              -- איזה פריט; ריק = פתיחת האפליקציה
  opens   integer not null default 0                                            -- כמה פעמים
);
create unique index daily_stats_key on daily_stats
  (day, coalesce(item_id, '00000000-0000-0000-0000-000000000000'));             -- שורה אחת לכל יום+פריט
create index daily_stats_item on daily_stats (item_id);                         -- סיכום לפי פריט
alter table daily_stats enable row level security;                              -- הרשאות פעילות
grant select on daily_stats to authenticated;                                   -- צוות קורא (מוגבל בכלל)
create policy daily_stats_select on daily_stats for select using ((select private.is_staff())); -- רק הצוות

create or replace function public.track(p_item uuid default null) returns void  -- "נכנסו" / "צפו בפריט"
  language plpgsql security definer set search_path = '' as $$
begin
  if p_item is not null and not exists (select 1 from public.items              -- סופרים רק פריט קיים ומפורסם
       where id = p_item and status = 'published') then return; end if;
  insert into public.daily_stats (day, item_id, opens)
  values ((now() at time zone 'Asia/Jerusalem')::date, p_item, 1)               -- היום, הפריט, 1
  on conflict (day, coalesce(item_id, '00000000-0000-0000-0000-000000000000'))
  do update set opens = public.daily_stats.opens + 1;                           -- קיים → מוסיפים 1
end $$;
revoke all on function public.track(uuid) from public;                          -- סוגרים לכולם...
grant execute on function public.track(uuid) to anon, authenticated;            -- ...ופותחים רק את הספירה

-- ---------- 5. כניסת צוות: מי שהוזמן במייל נכנס אוטומטית לצוות ----------
create table staff_invites (
  email        text primary key check (email = lower(email)),                   -- המייל של המוזמן (אותיות קטנות)
  display_name text not null,                                                   -- איך יופיע
  role         app_role not null                                                -- מנהלת או עורך
);
alter table staff_invites enable row level security;                            -- אין גישה מהאפליקציה בכלל...
create policy invites_admin on staff_invites for all
  using ((select private.is_admin())) with check ((select private.is_admin())); -- ...חוץ מנחמי
grant select, insert, update, delete on staff_invites to authenticated;         -- (מוגבל בכלל שמעל)

create or replace function private.join_staff() returns trigger                 -- כשנפתח חשבון חדש:
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.staff (user_id, display_name, role)
  select new.id, i.display_name, i.role from public.staff_invites i
  where i.email = lower(new.email)                                              -- אם המייל הוזמן
  on conflict (user_id) do nothing;                                             -- ...מצרפים לצוות
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.join_staff();                           -- רץ על כל חשבון חדש
