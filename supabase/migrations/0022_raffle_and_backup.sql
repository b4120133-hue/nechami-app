-- =====================================================================
-- 0022 · הגרלה עם קישור אישי + רשימת גיבוי לדרייב
-- הגרלה: נרשמים פעם אחת (שם וטלפון), מקבלים קישור אישי. כל טלפון שנכנס דרכו בפעם הראשונה = עוד כרטיסים.
-- הכול דרך פונקציות. אף אחד מהקהל לא קורא את הטבלאות ישירות (גם לא רואה טלפונים של אחרים).
-- =====================================================================

create table public.raffle_settings (                                            -- הגדרות ההגרלה (שורה אחת)
  id          int primary key default 1 check (id = 1),                           -- תמיד שורה אחת
  open        boolean not null default false,                                     -- פתוחה להרשמה? (סגורה עד שמחליטים)
  title       text not null default 'הגרלה בקהילה של נחמי',                       -- הכותרת
  prize       text not null default '',                                           -- מה הפרס
  rules       text not null default '',                                           -- תקנון קצר
  ends_at     timestamptz,                                                        -- עד מתי (ריק = עד שסוגרים)
  per_signup  int not null default 1 check (per_signup between 0 and 1000),       -- כרטיסים על הרשמה
  per_friend  int not null default 10 check (per_friend between 0 and 1000),      -- כרטיסים על כל אדם שנכנס דרך הקישור
  updated_at  timestamptz not null default now()
);
insert into public.raffle_settings (id) values (1) on conflict do nothing;        -- השורה היחידה

create table public.raffle_entries (                                             -- מי נרשמה
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,                                                -- הקוד שבקישור האישי
  name       text not null check (char_length(name) between 2 and 60),            -- שם
  phone      text not null unique check (phone ~ '^05\d{8}$'),                    -- טלפון ישראלי, פעם אחת בלבד
  visitor    uuid,                                                                -- הקוד האקראי של הטלפון שנרשם (כדי שלא תספור את עצמה)
  created_at timestamptz not null default now()
);
create index raffle_entries_recent on public.raffle_entries (created_at);         -- הגנה מהצפה

create table public.raffle_refs (                                                -- מי נכנס דרך איזה קישור
  visitor    uuid primary key,                                                    -- כל טלפון נספר פעם אחת בלבד, לקישור הראשון שהביא אותו
  entry_id   uuid not null references public.raffle_entries on delete cascade,    -- של מי הקישור
  created_at timestamptz not null default now()
);
create index raffle_refs_entry on public.raffle_refs (entry_id);                  -- ספירה לכל משתתפת
create index raffle_refs_recent on public.raffle_refs (created_at);               -- הגנה מהצפה

create table public.raffle_draws (                                               -- תיעוד כל הגרלה שנעשתה
  id         uuid primary key default gen_random_uuid(),
  entry_id   uuid references public.raffle_entries on delete set null,            -- מי זכתה
  name       text not null, phone text not null,                                  -- נשמר גם אם הרשומה תימחק
  tickets    int not null, total int not null, entrants int not null,             -- כמה כרטיסים היו לה, מתוך כמה, וכמה משתתפות
  drawn_by   uuid default auth.uid(),                                             -- מי לחץ
  drawn_at   timestamptz not null default now()
);

alter table public.raffle_settings enable row level security;                     -- בלי כללים = אין גישה ישירה
alter table public.raffle_entries  enable row level security;
alter table public.raffle_refs     enable row level security;
alter table public.raffle_draws    enable row level security;
revoke all on public.raffle_settings, public.raffle_entries, public.raffle_refs, public.raffle_draws from anon, authenticated;

create or replace function private.raffle_live() returns boolean                  -- ההגרלה פתוחה עכשיו?
  language sql stable security definer set search_path = '' as $$
  select coalesce((select open and (ends_at is null or ends_at > now()) from public.raffle_settings where id = 1), false)
$$;
revoke all on function private.raffle_live() from public;

create or replace function public.raffle_info() returns json                      -- מה הקהל רואה: האם פתוח, פרס, כללים
  language sql stable security definer set search_path = '' as $$
  select json_build_object('open', (select private.raffle_live()), 'title', title, 'prize', prize, 'rules', rules,
    'ends_at', ends_at, 'per_signup', per_signup, 'per_friend', per_friend) from public.raffle_settings where id = 1
$$;
revoke all on function public.raffle_info() from public;
grant execute on function public.raffle_info() to anon, authenticated;

create or replace function public.raffle_join(p_name text, p_phone text, p_visitor uuid) returns json -- הרשמה; מחזיר את הקוד האישי
  language plpgsql security definer set search_path = '' as $$
declare ph text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');          -- רק ספרות
        nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));  -- שם נקי
        c text; e public.raffle_entries;
begin
  if not (select private.raffle_live()) then raise exception 'ההגרלה סגורה כרגע'; end if;
  if ph like '972%' then ph := '0' || substr(ph, 4); end if;                      -- 972… → 05…
  if ph !~ '^05\d{8}$' then raise exception 'מספר הטלפון לא תקין'; end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'נא לכתוב שם'; end if;
  select * into e from public.raffle_entries where phone = ph;                    -- כבר רשומה? מחזירים את אותו קוד (טלפון חדש / מחקה)
  if found then return json_build_object('code', e.code, 'again', true); end if;
  if (select count(*) from public.raffle_entries where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'יותר מדי הרשמות ברגע זה. נסו שוב בעוד דקה'; end if;          -- הצפה
  loop                                                                            -- קוד קצר וייחודי
    c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 7);               -- 7 תווים אקראיים (מחולל חזק של המסד)
    exit when not exists (select 1 from public.raffle_entries where code = c);
  end loop;
  insert into public.raffle_entries (code, name, phone, visitor) values (c, nm, ph, p_visitor);
  return json_build_object('code', c, 'again', false);
end $$;
revoke all on function public.raffle_join(text, text, uuid) from public;
grant execute on function public.raffle_join(text, text, uuid) to anon, authenticated;

create or replace function public.raffle_ref(p_code text, p_visitor uuid) returns void -- נכנסו דרך קישור אישי
  language plpgsql security definer set search_path = '' as $$
declare e public.raffle_entries;
begin
  if p_visitor is null or not (select private.raffle_live()) then return; end if;
  select * into e from public.raffle_entries where code = lower(coalesce(p_code, ''));
  if not found or e.visitor = p_visitor then return; end if;                      -- קוד לא קיים / נכנסה דרך הקישור של עצמה
  if exists (select 1 from public.raffle_entries where visitor = p_visitor) then return; end if; -- משתתפת אחרת לא נספרת כ"חברה"
  if (select count(*) from public.raffle_refs where created_at > now() - interval '1 minute') >= 600 then return; end if; -- הצפה
  insert into public.raffle_refs (visitor, entry_id) values (p_visitor, e.id) on conflict (visitor) do nothing; -- הקישור הראשון קובע
end $$;
revoke all on function public.raffle_ref(text, uuid) from public;
grant execute on function public.raffle_ref(text, uuid) to anon, authenticated;

create or replace function public.raffle_mine(p_code text) returns json           -- המשתתפת רואה כמה כרטיסים יש לה (רק מספרים)
  language sql stable security definer set search_path = '' as $$
  select json_build_object('friends', (select count(*) from public.raffle_refs r where r.entry_id = e.id),
    'tickets', s.per_signup + s.per_friend * (select count(*) from public.raffle_refs r where r.entry_id = e.id))
  from public.raffle_entries e, public.raffle_settings s where e.code = lower(coalesce(p_code, '')) and s.id = 1
$$;
revoke all on function public.raffle_mine(text) from public;
grant execute on function public.raffle_mine(text) to anon, authenticated;

create or replace function public.raffle_admin() returns json                     -- הכול למסך הניהול (רק מנהלת)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  return json_build_object(
    'settings', (select to_json(s) from public.raffle_settings s where id = 1),
    'live', (select private.raffle_live()),
    'entries', (select coalesce(json_agg(x order by x.tickets desc, x.created_at), '[]'::json) from (
       select e.id, e.name, e.phone, e.code, e.created_at, count(r.visitor)::int friends,
              s.per_signup + s.per_friend * count(r.visitor)::int tickets
       from public.raffle_entries e cross join public.raffle_settings s left join public.raffle_refs r on r.entry_id = e.id
       where s.id = 1 group by e.id, s.per_signup, s.per_friend) x),
    'draws', (select coalesce(json_agg(d order by d.drawn_at desc), '[]'::json) from public.raffle_draws d));
end $$;
revoke all on function public.raffle_admin() from public, anon;
grant execute on function public.raffle_admin() to authenticated;

create or replace function public.raffle_set(p jsonb) returns void                -- שמירת ההגדרות (רק מנהלת)
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  update public.raffle_settings set
    open = coalesce((p->>'open')::boolean, open), title = coalesce(p->>'title', title), prize = coalesce(p->>'prize', prize),
    rules = coalesce(p->>'rules', rules), ends_at = case when p ? 'ends_at' then nullif(p->>'ends_at', '')::timestamptz else ends_at end,
    per_signup = coalesce((p->>'per_signup')::int, per_signup), per_friend = coalesce((p->>'per_friend')::int, per_friend), updated_at = now()
  where id = 1;
end $$;
revoke all on function public.raffle_set(jsonb) from public, anon;
grant execute on function public.raffle_set(jsonb) to authenticated;

create or replace function public.raffle_draw() returns json                      -- הגרלה: לפי מספר הכרטיסים, בשרת, ונשמרת לתיעוד
  language plpgsql security definer set search_path = '' as $$
declare tot int; pick int; w record; n int; t json;
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  select coalesce(json_agg(x), '[]') into t from (                                -- כל המשתתפות עם הכרטיסים, בצילום אחד
    select e.id, e.name, e.phone, s.per_signup + s.per_friend * count(r.visitor)::int tickets
    from public.raffle_entries e cross join public.raffle_settings s left join public.raffle_refs r on r.entry_id = e.id
    where s.id = 1 group by e.id, s.per_signup, s.per_friend) x;
  select coalesce(sum((v->>'tickets')::int), 0), count(*) into tot, n from json_array_elements(t) v where (v->>'tickets')::int > 0;
  if tot = 0 then raise exception 'אין עדיין משתתפות עם כרטיסים'; end if;
  pick := 1 + (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % tot)::int; -- מספר אקראי חזק בין 1 לסך הכרטיסים
  select * into w from (select (v->>'id')::uuid id, v->>'name' name, v->>'phone' phone, (v->>'tickets')::int tickets,
      sum((v->>'tickets')::int) over (order by v->>'id') upto from json_array_elements(t) v where (v->>'tickets')::int > 0) z
    where upto >= pick order by upto limit 1;                                     -- מי שהכרטיס שנבחר נופל אצלה
  insert into public.raffle_draws (entry_id, name, phone, tickets, total, entrants) values (w.id, w.name, w.phone, w.tickets, tot, n);
  return json_build_object('name', w.name, 'phone', w.phone, 'tickets', w.tickets, 'total', tot, 'entrants', n);
end $$;
revoke all on function public.raffle_draw() from public, anon;
grant execute on function public.raffle_draw() to authenticated;

-- ---------------------------------------------------------------------
-- גיבוי: רשימת כל הקבצים (בלי pool – הוא העתק של הגיטהאב של יודי) + כל הנתונים, למנהלת בלבד.
-- ---------------------------------------------------------------------
create or replace function public.backup_files() returns json
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  return (select coalesce(json_agg(json_build_object('b', bucket_id, 'n', name, 's', (metadata->>'size')::bigint, 'e', metadata->>'eTag') order by bucket_id, name), '[]'::json)
          from storage.objects where bucket_id in ('media', 'thumbs', 'request-photos', 'crm-files') and name not like '%/.emptyFolderPlaceholder');
end $$;
revoke all on function public.backup_files() from public, anon;
grant execute on function public.backup_files() to authenticated;

create or replace function public.backup_data() returns json                      -- כל הטבלאות החשובות כ-JSON (בלי מפתחות סודיים)
  language plpgsql stable security definer set search_path = '' as $$
declare res jsonb := '{}'; t text; v jsonb;
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  foreach t in array array['corners','items','advertisers','reviews','requests','staff','staff_invites','crm_docs','likes','daily_stats','visits',
      'studio_tasks','studio_status_queue','studio_status_posted','studio_requests','studio_music','raffle_settings','raffle_entries','raffle_refs','raffle_draws'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into v; -- הטבלה כולה
    res := res || jsonb_build_object(t, v);
  end loop;
  return res::json;
end $$;
revoke all on function public.backup_data() from public, anon;
grant execute on function public.backup_data() to authenticated;
