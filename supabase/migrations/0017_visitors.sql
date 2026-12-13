-- =====================================================================
-- 0017 · אנשים שונים + זמן שהייה, בלי שמות
-- כל טלפון ממציא לעצמו קוד אקראי. לא נשמרים שם, טלפון, מייל, כתובת רשת או מה האדם צפה.
-- =====================================================================
create table public.visits (
  id         uuid primary key,                                                  -- ביקור אחד
  visitor    uuid not null,                                                     -- קוד אקראי של הטלפון
  started_at timestamptz not null default now(),                                -- מתי התחיל
  day        date not null default (now() at time zone 'Asia/Jerusalem')::date, -- היום בישראל
  seconds    integer check (seconds between 0 and 14400)                        -- כמה זמן היה על המסך; ריק = לא ידוע (היסטוריה ישנה)
);
create index visits_day on public.visits (day);                                 -- סיכום לפי ימים
create index visits_started on public.visits (started_at);                      -- הגנה מהצפה
alter table public.visits enable row level security;                            -- בלי שום כלל = אף אחד לא קורא ישירות
revoke all on public.visits from anon, authenticated;                           -- רק דרך הפונקציות למטה
grant select, insert, update, delete on public.visits to service_role;          -- לייבוא ההיסטוריה

create or replace function public.visit(p_visit uuid, p_visitor uuid, p_seconds integer default 0) returns void -- "נכנסתי" / "אני עדיין כאן"
  language plpgsql security definer set search_path = '' as $$
begin
  if p_visit is null or p_visitor is null then return; end if;                  -- חסר → לא סופרים
  update public.visits v
    set seconds = greatest(coalesce(v.seconds, 0),                              -- הזמן רק עולה
      least(coalesce(p_seconds, 0), 14400, extract(epoch from now() - v.started_at)::int + 5)) -- ולא יותר ממה שבאמת עבר
    where v.id = p_visit and v.visitor = p_visitor and v.started_at > now() - interval '1 day';
  if found then return; end if;
  if (select count(*) from public.visits where started_at > now() - interval '1 minute') >= 600 then return; end if; -- הצפה
  insert into public.visits (id, visitor, seconds) values (p_visit, p_visitor, 0) on conflict (id) do nothing; -- ביקור חדש
end $$;
revoke all on function public.visit(uuid, uuid, integer) from public;
grant execute on function public.visit(uuid, uuid, integer) to anon, authenticated; -- הקהל יכול רק לספור

create or replace function public.visit_stats() returns json                    -- הסיכום למסך "כמה נכנסו" (רק מנהלת)
  language plpgsql stable security definer set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Jerusalem')::date;                   -- היום בישראל
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  return (with
    m as (select visitor, count(*) n, sum(seconds) s from public.visits where day > t - 30 group by visitor), -- כל אדם ב-30 יום
    k as (select count(distinct visitor) filter (where day = t) p1, count(distinct visitor) filter (where day > t - 7) p7,
                 count(distinct visitor) filter (where day > t - 14 and day <= t - 7) p7prev,
                 count(distinct visitor) filter (where day > t - 30) p30, count(distinct visitor) pall,
                 round(avg(seconds) filter (where day = t)) a1, round(avg(seconds) filter (where day > t - 7)) a7,
                 round(avg(seconds) filter (where day > t - 30)) a30, coalesce(sum(seconds) filter (where day = t), 0) s1
          from public.visits)
    select json_build_object(
      'people', json_build_object('today', p1, 'week', p7, 'weekPrev', p7prev, 'month', p30, 'all', pall),
      'avg', json_build_object('today', a1, 'week', a7, 'month', a30), 'totalToday', s1,
      'freq', json_build_object('once', (select count(*) from m where n = 1), 'few', (select count(*) from m where n between 2 and 4), 'many', (select count(*) from m where n >= 5)),
      'top', (select coalesce(json_agg(json_build_object('visits', n, 'seconds', s) order by n desc, s desc nulls last), '[]'::json)
              from (select n, s from m where n > 1 order by n desc, s desc nulls last limit 10) x)) -- בלי הקוד עצמו
    from k);
end $$;
revoke all on function public.visit_stats() from public, anon;
grant execute on function public.visit_stats() to authenticated;
