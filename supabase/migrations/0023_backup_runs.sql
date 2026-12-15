-- גיבויים שבוצעו: מתי, מי, כמה קבצים. משמש לתזכורת "צריך לגבות" ליודי.
create table if not exists public.backup_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),            -- מתי הסתיים
  by_user uuid not null default auth.uid(),          -- מי גיבה (לדרייב שלו)
  files int not null default 0,                      -- כמה קבצים הועתקו הפעם
  bytes bigint not null default 0,                   -- כמה נפח
  failed int not null default 0                      -- כמה לא הועתקו
);
alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from anon;
grant select, insert on public.backup_runs to authenticated;
grant usage on sequence public.backup_runs_id_seq to authenticated;
create policy backup_runs_read on public.backup_runs for select to authenticated using ((select private.is_admin()));
create policy backup_runs_add on public.backup_runs for insert to authenticated with check ((select private.is_admin()) and by_user = (select auth.uid()));
