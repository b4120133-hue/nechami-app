-- =====================================================================
-- 0011 · סטודיו העריכה בלי גוגל (שלב ב)
-- מה שהסטודיו של יודי שמר בגוגל דרייב (קבצי JSON ותיקיות) עובר לכאן, כדי שהסטודיו לא יצטרך כניסה עם חשבון גוגל:
--   studio_tasks          ← הקובץ המשותף של המשימות היומיות (היה: קובץ JSON בדרייב)
--   studio_status_queue   ← מאגר הסטטוס (היה: התיקייה "📱 להעלאה לסטטוס"; הקבצים עצמם – בדלי media)
--   studio_status_posted  ← "כבר הועלה לסטטוס" לסרטוני הסדרות (היה: status-posted.json)
--   studio_requests       ← בקשות ליודי / ל-Claude (היה: התיקייה "📨 בקשות ל-Claude"; הצירופים – בדלי media)
--   studio_music          ← רשימת השירים לסרטונים ולתזכורות (היה: התיקייה "🎵 מוזיקה"; השירים – בדלי media)
-- "לפרסם בקהילה" / "לשמור בספרייה" לא צריכים טבלה חדשה: הם יוצרים פריט ב-items (כמו מסך "להעלות"), ונחמי מאשרת.
-- מדורי הקהילה (היו: גיליון + טופס של גוגל) = הפינות שכבר קיימות ב-corners.
-- תלוי ב-0009 (הדלי media). אפשר להריץ שוב בלי נזק (if not exists / drop if exists).
-- =====================================================================

-- ---------- 0. עדכון "מתי ומי" בכל שמירה ----------
create or replace function private.touch_studio() returns trigger             -- כל שמירה: מתי ומי
  language plpgsql security definer set search_path = '' as $$                   -- בהרשאות המסד, בלי חיפוש בסכמות אחרות
begin                                                                            -- התחלה
  new.updated_at := now();                                                      -- מתי
  new.updated_by := (select auth.uid());                                        -- מי (השרת קובע, לא השולח)
  return new;                                                                   -- ממשיכים בשמירה
end $$;                                                                          -- סוף הפונקציה
revoke all on function private.touch_studio() from public;                      -- רק כטריגר

-- ---------- 1. המשימות היומיות (משותפות לנחמי, ליודי ולעורכים) ----------
create table if not exists public.studio_tasks (                                 -- טבלה חדשה (אם עוד אין)
  id         text primary key check (length(id) between 1 and 80),             -- המזהה שהסטודיו נותן למשימה
  data       jsonb not null check (jsonb_typeof(data) = 'object'                -- המשימה כמו שהסטודיו שומר אותה
                                   and octet_length(data::text) < 2000000),     -- 🛡️ עד 2MB (יש משימות עם תמונת רקע)
  u          bigint not null default 0,                                         -- מתי השתנתה (מילישניות, לפי הטלפון) – "האחרון מנצח"
  gone       bigint,                                                            -- מתי נמחקה (ריק = פעילה); נשמר כדי שלא תחזור מטלפון אחר
  updated_at timestamptz not null default now(),                                -- שמירה אחרונה במסד
  updated_by uuid default auth.uid() references auth.users on delete set null   -- מי שמר
);                                                                               -- סוף הטבלה
alter table public.studio_tasks enable row level security;                     -- בלי גישה בלי הרשאה
drop policy if exists studio_tasks_read on public.studio_tasks;                 -- (הרצה חוזרת)
create policy studio_tasks_read on public.studio_tasks for select to authenticated -- כלל הרשאה:
  using ((select private.is_staff()));                                          -- צוות קורא
drop policy if exists studio_tasks_insert on public.studio_tasks;                -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_tasks_insert on public.studio_tasks for insert to authenticated -- כלל הרשאה:
  with check ((select private.is_staff()));                                     -- צוות מוסיף
drop policy if exists studio_tasks_update on public.studio_tasks;                -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_tasks_update on public.studio_tasks for update to authenticated -- כלל הרשאה:
  using ((select private.is_staff())) with check ((select private.is_staff())); -- צוות מעדכן (גם "נמחקה")
drop policy if exists studio_tasks_delete on public.studio_tasks;                -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_tasks_delete on public.studio_tasks for delete to authenticated -- כלל הרשאה:
  using ((select private.is_admin()));                                          -- מחיקה אמיתית – רק נחמי (הסטודיו מסמן gone)
grant select, insert, update, delete on public.studio_tasks to authenticated;  -- (מוגבל בכללים שמעל)
revoke all on public.studio_tasks from anon;                                    -- קהל: כלום
drop trigger if exists studio_tasks_touch on public.studio_tasks;                -- מוחקים טריגר ישן (הרצה חוזרת)
create trigger studio_tasks_touch before insert or update on public.studio_tasks -- טריגר:
  for each row execute function private.touch_studio();                         -- מתי ומי
create index if not exists studio_tasks_by_user on public.studio_tasks (updated_by); -- מהיר למחיקת משתמש

-- ---------- 2. מאגר הסטטוס: סרטונים שמחכים לעלות לסטטוס בוואטסאפ ----------
create table if not exists public.studio_status_queue (                          -- טבלה חדשה (אם עוד אין)
  id           uuid primary key default gen_random_uuid(),                      -- מזהה
  grp          text not null check (length(grp) between 1 and 40),             -- חלקים של אותו סרטון – אותה קבוצה
  part         int not null default 1 check (part >= 1),                        -- מספר החלק
  parts        int not null default 1 check (parts >= part),                    -- כמה חלקים יש
  title        text not null check (length(trim(title)) between 1 and 200),     -- השם שמוצג
  post_at      text not null check (post_at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),    -- מתי להעלות (שעון ישראל, כמו שהסטודיו שומר)
  rep          text not null default 'once' check (rep in ('once', 'day', 'week')), -- פעם אחת / כל יום / כל שבוע
  name         text not null check (length(name) between 1 and 200),            -- שם הקובץ
  storage_path text not null unique check (storage_path not like '%..%'),       -- 🛡️ הקובץ בדלי media (קובץ אחד = שורה אחת)
  mime         text,                                                            -- סוג הקובץ
  size_bytes   bigint check (size_bytes is null or size_bytes >= 0),            -- גודל
  done_at      timestamptz,                                                     -- הועלה / הוצא (ריק = מחכה). נשאר כמה ימים בשביל "↩️ לבטל"
  created_by   uuid default auth.uid() references auth.users on delete set null, -- מי הוסיף
  created_at   timestamptz not null default now()                               -- מתי נוסף
);                                                                               -- סוף הטבלה
alter table public.studio_status_queue enable row level security;              -- בלי גישה בלי הרשאה
drop policy if exists studio_queue_read on public.studio_status_queue;           -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_queue_read on public.studio_status_queue for select to authenticated -- כלל הרשאה:
  using ((select private.is_staff()));                                          -- צוות רואה את כל התור
drop policy if exists studio_queue_insert on public.studio_status_queue;         -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_queue_insert on public.studio_status_queue for insert to authenticated -- כלל הרשאה:
  with check ((select private.is_staff())                                       -- רק צוות
              and created_by = (select auth.uid())                              -- בשם עצמו
              and split_part(storage_path, '/', 1) = (select auth.uid())::text); -- 🛡️ רק קובץ שהוא עצמו העלה
drop policy if exists studio_queue_update on public.studio_status_queue;         -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_queue_update on public.studio_status_queue for update to authenticated -- כלל הרשאה:
  using ((select private.is_staff())) with check ((select private.is_staff())); -- צוות משנה זמן / מסמן "הועלה" (תור משותף)
drop policy if exists studio_queue_delete on public.studio_status_queue;         -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_queue_delete on public.studio_status_queue for delete to authenticated -- כלל הרשאה:
  using ((select private.is_admin())                                            -- נחמי – הכול
         or ((select private.is_staff()) and created_by = (select auth.uid()))); -- איש צוות – רק מה שהוא הוסיף
grant select, insert, update, delete on public.studio_status_queue to authenticated; -- (מוגבל בכללים שמעל)
revoke all on public.studio_status_queue from anon;                             -- קהל: כלום
create or replace function private.studio_queue_guard() returns trigger         -- 🛡️ בעדכון: הקובץ והבעלים לא משתנים
  language plpgsql security definer set search_path = '' as $$                   -- בהרשאות המסד, בלי חיפוש בסכמות אחרות
begin                                                                            -- התחלה
  if new.storage_path is distinct from old.storage_path                          -- החלפת קובץ
     or new.created_by is distinct from old.created_by then                      -- או החלפת בעלים
    raise exception 'אי אפשר להחליף את הקובץ או את מי שהוסיף אותו';              -- עוצרים עם הודעה בעברית
  end if;                                                                        -- סוף התנאי
  return new;                                                                   -- כל השאר (זמן, חזרה, הועלה) – מותר
end $$;                                                                          -- סוף הפונקציה
revoke all on function private.studio_queue_guard() from public;                -- רק כטריגר
drop trigger if exists studio_queue_guard on public.studio_status_queue;         -- מוחקים טריגר ישן (הרצה חוזרת)
create trigger studio_queue_guard before update on public.studio_status_queue    -- טריגר:
  for each row execute function private.studio_queue_guard();                   -- רץ לפני כל עדכון
create index if not exists studio_queue_waiting on public.studio_status_queue (post_at) where done_at is null; -- ⚡ התור עצמו
create index if not exists studio_queue_done on public.studio_status_queue (done_at) where done_at is not null; -- ⚡ ניקוי ישנים
create index if not exists studio_queue_by_user on public.studio_status_queue (created_by); -- ⚡ בדיקת הרשאה למחיקה

-- ---------- 3. "כבר הועלה לסטטוס" – סרטוני הסדרות (שבת, בוקר…) שכבר עלו או שדילגו עליהם ----------
create table if not exists public.studio_status_posted (                         -- טבלה חדשה (אם עוד אין)
  key       text primary key check (key ~ '^[^@[:space:]]{1,80}@\d{4}-\d{2}-\d{2}$'),  -- "<סדרה>@<תאריך>" כמו בסטודיו
  posted_at timestamptz not null default now(),                                 -- מתי סומן
  posted_by uuid default auth.uid() references auth.users on delete set null    -- מי סימן
);                                                                               -- סוף הטבלה
alter table public.studio_status_posted enable row level security;             -- בלי גישה בלי הרשאה
drop policy if exists studio_posted_all on public.studio_status_posted;          -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_posted_all on public.studio_status_posted for all to authenticated -- כלל הרשאה:
  using ((select private.is_staff())) with check ((select private.is_staff())); -- צוות: מסמן, מבטל, מנקה ישנים
grant select, insert, update, delete on public.studio_status_posted to authenticated; -- (מוגבל בכלל שמעל)
revoke all on public.studio_status_posted from anon;                            -- קהל: כלום

-- ---------- 4. בקשות ליודי / ל-Claude מהסטודיו ----------
create table if not exists public.studio_requests (                              -- טבלה חדשה (אם עוד אין)
  id           text primary key check (id ~ '^r[0-9a-z]{4,20}$'),               -- המזהה שהסטודיו נותן ("r" + זמן)
  body         text not null default '' check (length(body) <= 5000),           -- מה ביקשו (הטקסט)
  link         text not null default '' check (length(link) <= 2000),           -- קישור (אם יש)
  files        jsonb not null default '[]' check (jsonb_typeof(files) = 'array' -- צירופים: [{name, path, mime, size}] בדלי media
                                                  and jsonb_array_length(files) <= 30), -- 🛡️ עד 30 צירופים
  status       text not null default 'new'                                      -- חדש / בעבודה / שאלה / מוכן
                 check (status in ('new', 'working', 'question', 'done')),       -- רק ארבעת המצבים
  answer       text check (length(answer) <= 10000),                            -- התשובה (כשיודי / Claude עונים כאן ולא ב-answers.json)
  created_by   uuid default auth.uid() references auth.users on delete set null, -- מי ביקש
  created_at   timestamptz not null default now(),                              -- מתי
  updated_at   timestamptz not null default now(),                              -- שינוי אחרון
  updated_by   uuid default auth.uid() references auth.users on delete set null -- מי שינה
);                                                                               -- סוף הטבלה
alter table public.studio_requests enable row level security;                  -- בלי גישה בלי הרשאה
drop policy if exists studio_requests_read on public.studio_requests;            -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_requests_read on public.studio_requests for select to authenticated -- כלל הרשאה:
  using ((select private.is_staff()));                                          -- צוות רואה את הבקשות
drop policy if exists studio_requests_insert on public.studio_requests;          -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_requests_insert on public.studio_requests for insert to authenticated -- כלל הרשאה:
  with check ((select private.is_staff()) and created_by = (select auth.uid())); -- צוות שולח, בשם עצמו
drop policy if exists studio_requests_update on public.studio_requests;          -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_requests_update on public.studio_requests for update to authenticated -- כלל הרשאה:
  using ((select private.is_admin())) with check ((select private.is_admin())); -- עונים / משנים מצב – רק מנהל (נחמי / יודי)
drop policy if exists studio_requests_delete on public.studio_requests;          -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_requests_delete on public.studio_requests for delete to authenticated -- כלל הרשאה:
  using ((select private.is_admin()));                                          -- מחיקה – רק מנהל
grant select, insert, update, delete on public.studio_requests to authenticated; -- (מוגבל בכללים שמעל)
revoke all on public.studio_requests from anon;                                 -- קהל: כלום
create or replace function private.studio_requests_guard() returns trigger      -- 🛡️ בקשה חדשה תמיד מתחילה "חדשה", בלי תשובה
  language plpgsql security definer set search_path = '' as $$                   -- בהרשאות המסד, בלי חיפוש בסכמות אחרות
begin                                                                            -- התחלה
  new.created_at := now();                                                      -- השרת קובע מתי
  if not (select private.is_admin()) then                                       -- לא מנהל:
    new.status := 'new'; new.answer := null;                                    -- לא מסמן "מוכן" ולא כותב תשובה לעצמו
  end if;                                                                        -- סוף התנאי
  return new;                                                                   -- שומרים
end $$;                                                                          -- סוף הפונקציה
revoke all on function private.studio_requests_guard() from public;             -- רק כטריגר
drop trigger if exists studio_requests_guard on public.studio_requests;          -- מוחקים טריגר ישן (הרצה חוזרת)
create trigger studio_requests_guard before insert on public.studio_requests     -- טריגר:
  for each row execute function private.studio_requests_guard();                -- רץ לפני כל בקשה חדשה
drop trigger if exists studio_requests_touch on public.studio_requests;          -- מוחקים טריגר ישן (הרצה חוזרת)
create trigger studio_requests_touch before insert or update on public.studio_requests -- טריגר:
  for each row execute function private.touch_studio();                         -- מתי ומי
create index if not exists studio_requests_new on public.studio_requests (created_at desc) where status <> 'done'; -- ⚡ מה שעוד פתוח
create index if not exists studio_requests_by_user on public.studio_requests (created_by); -- ⚡ בדיקות הרשאה
create index if not exists studio_requests_by_updater on public.studio_requests (updated_by); -- ⚡ מחיקת משתמש

-- ---------- 5. מוזיקה לסרטונים ולתזכורות ----------
create table if not exists public.studio_music (                                 -- טבלה חדשה (אם עוד אין)
  id           uuid primary key default gen_random_uuid(),                      -- מזהה (בסטודיו: "mu_<id>")
  style        text not null check (style in ('happy', 'calm', 'classic', 'piano', 'upbeat')), -- סגנון (כמו בבחירה בסטודיו)
  title        text not null check (length(trim(title)) between 1 and 200),     -- שם השיר
  storage_path text not null unique check (storage_path not like '%..%'),       -- הקובץ בדלי media (למשל <uid של נחמי>/music/happy/...)
  mime         text,                                                            -- סוג (audio/mpeg…)
  license      text,                                                            -- רישיון (למשל Pixabay Content License)
  source       text,                                                            -- מאיפה הורד
  sort         int not null default 0,                                          -- סדר בתוך הסגנון
  created_at   timestamptz not null default now()                               -- מתי נוסף
);                                                                               -- סוף הטבלה
alter table public.studio_music enable row level security;                     -- בלי גישה בלי הרשאה
drop policy if exists studio_music_read on public.studio_music;                  -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_music_read on public.studio_music for select to authenticated -- כלל הרשאה:
  using ((select private.is_staff()));                                          -- צוות שומע ובוחר
drop policy if exists studio_music_admin on public.studio_music;                 -- מוחקים כלל ישן (הרצה חוזרת)
create policy studio_music_admin on public.studio_music for all to authenticated -- כלל הרשאה:
  using ((select private.is_admin())) with check ((select private.is_admin())); -- מוסיפים / מסירים שירים – רק מנהל
grant select, insert, update, delete on public.studio_music to authenticated;  -- (מוגבל בכללים שמעל)
revoke all on public.studio_music from anon;                                    -- קהל: כלום

-- ---------- 6. הדלי media: גם שירים (audio) ----------
-- 0009 מתיר בדלי רק סרטונים, תמונות ו-PDF. השירים של הסטודיו (וצירופי קול בבקשות) הם audio/*.
-- מוסיפים בלי למחוק את מה שיש (אם הדלי עוד לא קיים – לא קורה כלום; מריצים שוב אחרי 0009).
update storage.buckets                                                           -- מעדכנים את הדלי media
   set allowed_mime_types = (select array_agg(distinct t)                        -- הרשימה הקיימת + audio/*
                               from unnest(coalesce(allowed_mime_types, '{}') || array['audio/*']) as t) -- פורקים, מוסיפים ומאחדים
 where id = 'media' and not ('audio/*' = any(coalesce(allowed_mime_types, '{}'))); -- רק אם עוד לא שם
