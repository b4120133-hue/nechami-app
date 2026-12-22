-- 1) "להוריד מ'חדש'": פריט ישן שנחמי מסדרת לפינה לא מציף את "חדש". נשאר בפינה שלו כרגיל.
alter table public.items add column if not exists off_new boolean not null default false; -- true = לא מופיע ב"חדש"

-- 2) הגרלה: חבר נספר רק אם הוא עצמו נרשם להגרלה עם טלפון (כך אי אפשר לנפח כרטיסים בגלישה בסתר).
create or replace function private.raffle_friends(p_entry uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.raffle_refs r                                   -- מי שנכנס דרך הקישור
  where r.entry_id = p_entry
    and exists (select 1 from public.raffle_entries e where e.visitor = r.visitor)  -- ונרשם בעצמו (טלפון ייחודי)
$$;

create or replace function public.raffle_mine(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('friends', private.raffle_friends(e.id),
    'tickets', s.per_signup + s.per_friend * private.raffle_friends(e.id))
  from public.raffle_entries e, public.raffle_settings s where e.code = lower(coalesce(p_code, '')) and s.id = 1
$$;

create or replace function public.raffle_admin() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  return json_build_object(
    'settings', (select to_json(s) from public.raffle_settings s where id = 1),
    'live', (select private.raffle_live()),
    'entries', (select coalesce(json_agg(x order by x.tickets desc, x.created_at), '[]'::json) from (
       select e.id, e.name, e.phone, e.code, e.created_at, private.raffle_friends(e.id) friends,
              s.per_signup + s.per_friend * private.raffle_friends(e.id) tickets
       from public.raffle_entries e cross join public.raffle_settings s where s.id = 1) x),
    'draws', (select coalesce(json_agg(d order by d.drawn_at desc), '[]'::json) from public.raffle_draws d));
end $$;

create or replace function public.raffle_draw() returns json
language plpgsql security definer set search_path = '' as $$
declare tot int; pick int; w record; n int; t json;
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  select coalesce(json_agg(x), '[]') into t from (
    select e.id, e.name, e.phone, s.per_signup + s.per_friend * private.raffle_friends(e.id) tickets
    from public.raffle_entries e cross join public.raffle_settings s where s.id = 1) x;
  select coalesce(sum((v->>'tickets')::int), 0), count(*) into tot, n from json_array_elements(t) v where (v->>'tickets')::int > 0;
  if tot = 0 then raise exception 'אין עדיין משתתפות עם כרטיסים'; end if;
  pick := 1 + (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % tot)::int;
  select * into w from (select (v->>'id')::uuid id, v->>'name' name, v->>'phone' phone, (v->>'tickets')::int tickets,
      sum((v->>'tickets')::int) over (order by v->>'id') upto from json_array_elements(t) v where (v->>'tickets')::int > 0) z
    where upto >= pick order by upto limit 1;
  insert into public.raffle_draws (entry_id, name, phone, tickets, total, entrants) values (w.id, w.name, w.phone, w.tickets, tot, n);
  return json_build_object('name', w.name, 'phone', w.phone, 'tickets', w.tickets, 'total', tot, 'entrants', n);
end $$;

-- raffle_ref: מי שכבר רשום לא נספר כחבר של אחר; מי שעוד לא רשום – נרשם עכשיו כ"הגיע דרך", ונספר כשיירשם.
revoke all on function private.raffle_friends(uuid) from public, anon, authenticated;
