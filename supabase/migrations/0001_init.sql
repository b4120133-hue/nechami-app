-- =====================================================================
-- 0001 · התשתית של המערכת של נחמי (מסד הנתונים)
-- כל טבלה כאן היא "מגירה" אחת. ההרשאות (RLS) קובעות מי רואה ומי משנה.
-- =====================================================================

create extension if not exists pg_trgm;                                   -- מאפשר חיפוש לפי חלק ממילה

-- ---------- סוגים קבועים (רשימות סגורות של ערכים) ----------
create type app_role    as enum ('admin', 'editor');                       -- מנהלת (נחמי/יודי) או עורך (אתה)
create type item_kind   as enum ('video', 'image', 'text', 'recipe', 'link', 'file'); -- סוג הפריט
create type item_status as enum (                                         -- איפה הפריט נמצא בתהליך
  'draft',                                                                -- טיוטה, עוד לא נשלח
  'pending_review',                                                       -- מחכה לאישור של נחמי
  'changes_requested',                                                    -- נחמי ביקשה תיקון
  'published',                                                            -- מפורסם לקהל
  'archived'                                                              -- הוסר מהתצוגה (לא נמחק)
);
create type item_source as enum ('upload', 'bot', 'studio', 'editor', 'migration'); -- מאיפה הפריט הגיע

-- ---------- צוות: מי מורשה לנהל ----------
create table staff (
  user_id      uuid primary key references auth.users on delete cascade,  -- החשבון של האדם
  display_name text not null,                                             -- השם שמוצג
  role         app_role not null,                                         -- מנהלת או עורך
  created_at   timestamptz not null default now()                         -- מתי נוסף
);

-- פונקציות עזר: "האם המשתמש המחובר הוא מהצוות / מנהל?"
create function is_staff() returns boolean                                -- כל איש צוות
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid())          -- מחפש אותו ברשימת הצוות
$$;
create function is_admin() returns boolean                                -- רק מנהלים
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and role = 'admin') -- צוות + תפקיד מנהלת
$$;

-- ---------- פינות (המדורים: מתכונים, שידוכים...) ----------
create table corners (
  id              uuid primary key default gen_random_uuid(),             -- מזהה פנימי
  parent_id       uuid references corners on delete restrict,             -- פינה-אם (ריק = פינה ראשית)
  title           text not null check (length(trim(title)) > 0),         -- שם הפינה (חובה)
  icon            text,                                                   -- אימוג'י/אייקון לכפתור
  keywords        text[] not null default '{}',                           -- מילים לניחוש פינה אוטומטי
  drive_folder_id text unique,                                            -- התיקייה המקבילה בדרייב
  sort            int not null default 0,                                 -- סדר הופעה
  is_public       boolean not null default true,                          -- האם הקהל רואה אותה
  created_at      timestamptz not null default now()                      -- מתי נפתחה
);
create unique index corners_no_duplicates                                 -- 🛡️ מונע שתי פינות באותו שם באותו מקום
  on corners (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(title)));

-- ---------- מפרסמים ----------
create table advertisers (
  id         uuid primary key default gen_random_uuid(),                  -- מזהה פנימי
  name       text not null check (length(trim(name)) > 0),                -- שם העסק
  created_at timestamptz not null default now()                           -- מתי נוסף
);
create unique index advertisers_no_duplicates on advertisers (lower(trim(name))); -- 🛡️ אין שני מפרסמים באותו שם

-- ---------- פריטים (כל סרטון/תמונה/מתכון/טקסט) ----------
create table items (
  id             uuid primary key default gen_random_uuid(),              -- מזהה פנימי
  corner_id      uuid references corners on delete restrict,              -- לאיזו פינה שייך
  advertiser_id  uuid references advertisers on delete set null,          -- מפרסם (אם יש)
  title          text not null check (length(trim(title)) > 0),           -- כותרת (חובה)
  kind           item_kind not null,                                      -- סוג הפריט
  body           text,                                                    -- טקסט/מתכון עצמו
  url            text,                                                    -- קישור (לפריט מסוג קישור)
  drive_file_id  text unique,                                             -- 🛡️ הקובץ בדרייב – אותו קובץ לא נכנס פעמיים
  mime           text,                                                    -- סוג הקובץ הטכני
  size_bytes     bigint,                                                  -- גודל הקובץ
  duration_s     numeric,                                                 -- אורך סרטון בשניות
  thumb_path     text,                                                    -- תמונה ממוזערת (לדפדוף מהיר)
  status         item_status not null default 'draft',                    -- שלב בתהליך
  source         item_source not null default 'upload',                   -- מאיפה הגיע
  created_by     uuid references auth.users on delete set null,           -- מי העלה
  published_at   timestamptz,                                             -- מתי פורסם
  created_at     timestamptz not null default now(),                      -- מתי נוצר
  updated_at     timestamptz not null default now(),                      -- שינוי אחרון
  search         tsvector generated always as                             -- אינדקס חיפוש (מתעדכן לבד)
                   (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(body, ''))) stored,
  constraint published_needs_corner                                       -- 🛡️ אי אפשר לפרסם בלי פינה
    check (status <> 'published' or corner_id is not null)
);
create unique index items_unique_title_per_corner                         -- 🛡️ אין שני פריטים פעילים באותו שם באותה פינה
  on items (corner_id, lower(trim(title))) where status <> 'archived';
create index items_feed       on items (corner_id, status, published_at desc); -- ⚡ טעינת גלריה מהירה
create index items_new        on items (status, published_at desc);        -- ⚡ "חדש השבוע"
create index items_search     on items using gin (search);                 -- ⚡ חיפוש מילים
create index items_title_trgm on items using gin (title gin_trgm_ops);      -- ⚡ חיפוש חלקי בכותרת

-- ---------- אישורים (נחמי מאשרת או מחזירה עם הערה) ----------
create table reviews (
  id         uuid primary key default gen_random_uuid(),                  -- מזהה פנימי
  item_id    uuid not null references items on delete cascade,            -- על איזה פריט
  author     uuid not null references auth.users on delete cascade,       -- מי כתב
  decision   text not null check (decision in ('approved', 'changes')),   -- אישור או בקשת תיקון
  note       text,                                                        -- הערה כתובה
  voice_path text,                                                        -- הערה קולית (קובץ)
  created_at timestamptz not null default now()                           -- מתי
);
create index reviews_by_item on reviews (item_id, created_at desc);       -- ⚡ היסטוריה לפי פריט

-- ---------- בקשות פרסום מהקהל ----------
create table ad_requests (
  id         uuid primary key default gen_random_uuid(),                  -- מזהה פנימי
  name       text not null check (length(name) between 2 and 80),        -- שם הפונה (מוגבל באורך)
  phone      text not null check (phone ~ '^[0-9+\- ]{9,15}$'),           -- טלפון תקין בלבד
  business   text check (length(business) <= 120),                        -- שם העסק
  message    text check (length(message) <= 1500),                        -- תוכן הבקשה
  status     text not null default 'new' check (status in ('new', 'handled', 'spam')), -- טיפול
  created_at timestamptz not null default now()                           -- מתי נשלח
);

-- ---------- יומן פעולות (מי עשה מה, ולביטול פעולות) ----------
create table activity (
  id      bigint generated always as identity primary key,                -- מספר רץ
  at      timestamptz not null default now(),                             -- מתי
  actor   uuid references auth.users on delete set null,                  -- מי
  action  text not null,                                                  -- מה (publish / move / archive...)
  item_id uuid references items on delete set null,                       -- על איזה פריט
  detail  jsonb not null default '{}'                                     -- פרטים (מאיפה לאן וכו')
);

-- ---------- אוטומציות קטנות ----------
create function touch_item() returns trigger language plpgsql as $$
begin
  new.updated_at := now();                                                -- מעדכן "שינוי אחרון"
  if new.status = 'published' and (old.status is distinct from 'published') then
    new.published_at := coalesce(new.published_at, now());               -- רושם מתי פורסם
  end if;
  return new;                                                             -- ממשיך לשמור
end $$;
create trigger items_touch before update on items                        -- רץ לפני כל עדכון פריט
  for each row execute function touch_item();

-- =====================================================================
-- גישה דרך האינטרנט (API): פותחים רק את מה שצריך. מה מותר בפועל – נקבע ב-RLS למטה.
-- =====================================================================
grant usage on schema public to anon, authenticated;                       -- מותר "להיכנס" לאזור הטבלאות
grant select on corners, advertisers, items to anon;                       -- קהל: קריאה בלבד (מסונן ב-RLS)
grant insert on ad_requests to anon;                                       -- קהל: רק שליחת בקשת פרסום
grant select, insert, update, delete on staff, corners, advertisers, items, reviews, ad_requests to authenticated; -- מחוברים: לפי RLS
grant select, insert on activity to authenticated;                         -- יומן: רק הוספה וקריאה (אי אפשר למחוק עקבות)
grant execute on function is_staff(), is_admin() to anon, authenticated;   -- פונקציות הבדיקה

-- =====================================================================
-- הרשאות (RLS): הקהל רואה רק מה שפורסם. הצוות מנהל. מנהלת מפרסמת.
-- =====================================================================
alter table staff       enable row level security;                        -- נעילת כל טבלה
alter table corners     enable row level security;
alter table advertisers enable row level security;
alter table items       enable row level security;
alter table reviews     enable row level security;
alter table ad_requests enable row level security;
alter table activity    enable row level security;

-- צוות
create policy staff_read on staff for select
  using (user_id = auth.uid() or is_admin());                             -- כל אחד רואה את עצמו, מנהל רואה הכול
create policy staff_admin on staff for all
  using (is_admin()) with check (is_admin());                             -- רק מנהל מוסיף/מסיר צוות

-- פינות
create policy corners_read on corners for select
  using (is_public or is_staff());                                        -- קהל: פינות ציבוריות; צוות: הכול
create policy corners_write on corners for all
  using (is_admin()) with check (is_admin());                             -- רק מנהלת פותחת/משנה פינות

-- מפרסמים
create policy advertisers_read on advertisers for select using (true);    -- שם מפרסם מוצג לקהל ליד המודעה
create policy advertisers_write on advertisers for all
  using (is_staff()) with check (is_staff());                             -- הצוות מוסיף מפרסמים

-- פריטים
create policy items_public_read on items for select
  using (status = 'published'                                             -- קהל: רק מה שפורסם
         and exists (select 1 from corners c where c.id = corner_id and c.is_public)); -- ובפינה ציבורית
create policy items_staff_read on items for select using (is_staff());    -- צוות: רואה הכול
create policy items_insert on items for insert
  with check (is_staff()                                                  -- רק צוות מעלה
              and created_by = auth.uid()                                 -- נרשם על שמו
              and (is_admin() or status in ('draft', 'pending_review'))); -- עורך לא מפרסם ישירות
create policy items_admin_update on items for update
  using (is_admin()) with check (is_admin());                             -- מנהלת משנה הכול
create policy items_editor_update on items for update
  using (is_staff() and created_by = auth.uid()                           -- עורך – רק את שלו
         and status in ('draft', 'pending_review', 'changes_requested'))  -- ורק לפני פרסום
  with check (status in ('draft', 'pending_review', 'changes_requested')); -- ולא יכול להפוך ל"מפורסם"
create policy items_admin_delete on items for delete using (is_admin());  -- מחיקה – רק מנהלת

-- אישורים
create policy reviews_read on reviews for select using (is_staff());      -- הצוות רואה את ההערות
create policy reviews_write on reviews for insert
  with check (is_staff() and author = auth.uid());                        -- כותבים הערה רק בשם עצמך

-- בקשות פרסום
create policy ad_requests_public_insert on ad_requests for insert
  to anon, authenticated with check (status = 'new');                     -- הקהל רק שולח (לא רואה)
create policy ad_requests_admin on ad_requests for select using (is_admin()); -- רק מנהלת קוראת
create policy ad_requests_admin_upd on ad_requests for update
  using (is_admin()) with check (is_admin());                             -- רק מנהלת מסמנת "טופל"

-- יומן
create policy activity_read on activity for select using (is_staff());    -- הצוות רואה את היומן
create policy activity_write on activity for insert
  with check (is_staff() and actor = auth.uid());                         -- רושמים פעולה רק בשם עצמך

-- =====================================================================
-- אחסון תמונות ממוזערות (קטנות ומהירות – הסרטונים עצמם נשארים בדרייב)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbs', 'thumbs', true, 524288, array['image/jpeg', 'image/webp']) -- ציבורי, עד חצי מגה, רק תמונות
on conflict (id) do nothing;
create policy thumbs_staff_write on storage.objects for insert to authenticated
  with check (bucket_id = 'thumbs' and is_staff());                       -- רק צוות מעלה תמונות ממוזערות
create policy thumbs_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'thumbs' and is_staff());                            -- ורק צוות מחליף
