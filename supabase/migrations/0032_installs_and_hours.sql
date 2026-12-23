-- כמה הורידו את האפליקציה + גרפים לפי ימים ושעות (רק למנהלת)
alter table public.visits add column if not exists installed boolean not null default false; -- הביקור נפתח מתוך האפליקציה המותקנת?

drop function if exists public.visit(uuid, uuid, integer);                      -- הגרסה הישנה (3 פרמטרים) מתחלפת
create or replace function public.visit(p_visit uuid, p_visitor uuid, p_seconds integer default 0, p_installed boolean default false) returns void -- "נכנסתי" / "אני עדיין כאן"
  language plpgsql security definer set search_path = '' as $$
begin
  if p_visit is null or p_visitor is null then return; end if;                  -- חסר → לא סופרים
  update public.visits v
    set seconds = greatest(coalesce(v.seconds, 0),                              -- הזמן רק עולה
      least(coalesce(p_seconds, 0), 14400, extract(epoch from now() - v.started_at)::int + 5)), -- ולא יותר ממה שבאמת עבר
        installed = v.installed or coalesce(p_installed, false)                 -- פעם אחת מותקן = מותקן
    where v.id = p_visit and v.visitor = p_visitor and v.started_at > now() - interval '1 day';
  if found then return; end if;
  if (select count(*) from public.visits where started_at > now() - interval '1 minute') >= 600 then return; end if; -- הצפה
  insert into public.visits (id, visitor, seconds, installed) values (p_visit, p_visitor, 0, coalesce(p_installed, false)) on conflict (id) do nothing; -- ביקור חדש
end $$;
revoke all on function public.visit(uuid, uuid, integer, boolean) from public;
grant execute on function public.visit(uuid, uuid, integer, boolean) to anon, authenticated; -- הקהל יכול רק לספור

create or replace function public.visit_series(p_days integer default 30) returns json -- גרפים: לפי ימים ולפי שעות (רק מנהלת)
  language plpgsql stable security definer set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Jerusalem')::date;                  -- היום בישראל
declare d integer := least(greatest(coalesce(p_days, 30), 1), 365);              -- טווח סביר
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  return json_build_object(
    'days', (select coalesce(json_agg(json_build_object('day', g::date, 'visits', coalesce(x.v, 0), 'people', coalesce(x.p, 0), 'installed', coalesce(x.i, 0)) order by g), '[]'::json)
             from generate_series(t - (d - 1), t, interval '1 day') g             -- כל יום בטווח, גם ריק
             left join (select day, count(*) v, count(distinct visitor) p, count(distinct visitor) filter (where installed) i
                        from public.visits where day > t - d group by day) x on x.day = g::date),
    'hours', (select json_agg(json_build_object('hour', h, 'range', coalesce(r.n, 0), 'today', coalesce(td.n, 0)) order by h)
              from generate_series(0, 23) h                                       -- 24 שעות
              left join (select extract(hour from started_at at time zone 'Asia/Jerusalem')::int hh, count(*) n
                         from public.visits where day > t - d group by 1) r on r.hh = h -- בכל הטווח
              left join (select extract(hour from started_at at time zone 'Asia/Jerusalem')::int hh, count(*) n
                         from public.visits where day = t group by 1) td on td.hh = h), -- רק היום
    'installs', json_build_object(                                               -- כמה הורידו (מאז שהתחלנו לספור)
      'all', (select count(distinct visitor) from public.visits where installed),
      'week', (select count(distinct visitor) from public.visits where installed and day > t - 7),
      'today', (select count(distinct visitor) from public.visits where installed and day = t),
      'since', (select min(started_at) from public.visits where installed)));    -- מאיזה רגע סופרים
end $$;
revoke all on function public.visit_series(integer) from public, anon;
grant execute on function public.visit_series(integer) to authenticated;          -- הבדיקה של מנהלת בפנים
