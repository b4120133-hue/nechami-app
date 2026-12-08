-- 0016: סרטוני נחמית מגיעים לאפליקציה לבד – בלי שיודי יעשה כלום.
-- כל 10 דקות השרת שלנו בודק את ה-GitHub הציבורי של יודי (nechami-studio, תיקיית pool/). אם יש שינוי – מעתיק את מה שחדש לדלי pool, ומוחק מה שיודי מחק.
-- (במקום app_sync.py אצל יודי: הסביבה של Claude אצלו חוסמת את הכתובת שלנו.)

create table if not exists public.pool_pull_state (                         -- מצב המשיכה (שורה אחת)
  id          int primary key check (id = 1),
  etag        text,                                                           -- "הגרסה האחרונה שראינו" אצל GitHub (בלי שינוי → בדיקה לא נספרת במכסה)
  commit_sha  text,                                                           -- הגרסה האחרונה שהועתקה במלואה
  shas        jsonb not null default '{}',                                    -- לכל קובץ: איזו גרסה שלו כבר אצלנו
  last_run    timestamptz,                                                    -- מתי רץ (לא יותר מפעם ב-3 דקות)
  last_result jsonb                                                           -- מה קרה בפעם האחרונה (לבדיקה)
);
insert into public.pool_pull_state (id) values (1) on conflict do nothing;
alter table public.pool_pull_state enable row level security;               -- 🛡️ רק השרת
revoke all on public.pool_pull_state from anon, authenticated;
grant select, insert, update on public.pool_pull_state to service_role;

create extension if not exists pg_cron;                                     -- תזמון בתוך המסד
create extension if not exists pg_net;                                      -- קריאה לכתובת מתוך המסד

select cron.unschedule('pool-pull') where exists (select 1 from cron.job where jobname = 'pool-pull'); -- הרצה חוזרת של הקובץ – בלי כפילות
select cron.schedule('pool-pull', '*/10 * * * *', $$                         -- כל 10 דקות
  select net.http_post(
    url := 'https://iaexoqubblgancpjhbgz.supabase.co/functions/v1/pool-sync',
    body := '{"action":"pull"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 150000)                                           -- העתקה יכולה לקחת עד דקתיים
$$);
