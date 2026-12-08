-- 0010: תיקונים מהבדיקה החיצונית (8.12). מריצים פעם אחת בעורך ה-SQL של Supabase.

-- ---------- 1. רשימת הצוות: עורך רואה רק את עצמו, נחמי רואה את כולם ----------
create or replace function public.team()                                       -- רשימת הצוות
returns table (email text, display_name text, role app_role, can_crm boolean, joined boolean, last_seen timestamptz)
  language sql stable security definer set search_path = '' as $$
  select i.email, i.display_name, i.role, i.can_crm,
         exists (select 1 from auth.users u join public.staff s on s.user_id = u.id where lower(u.email) = i.email), -- כבר נכנס?
         (select max(u.last_sign_in_at) from auth.users u where lower(u.email) = i.email)                             -- מתי נכנס לאחרונה
  from public.staff_invites i
  where (select private.is_admin())                                             -- מנהל: כל הרשימה
     or ((select private.is_staff()) and i.email = lower((select auth.jwt()) ->> 'email')) -- עורך: רק השורה שלו
  order by i.role, i.display_name;
$$;
revoke all on function public.team() from public, anon;
grant execute on function public.team() to authenticated;

-- ---------- 2. טופסי הקהל: טלפון אחיד, בלי מעקף ובלי שליחות מקבילות ----------
create or replace function private.phone_key(p text) returns text              -- טלפון בצורה אחידה: 0501234567
  language sql immutable set search_path = '' as $$
  select case when d like '972%' then '0' || substr(d, 4) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x;
$$;

create or replace function private.requests_guard() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare il timestamp := now() at time zone 'Asia/Jerusalem';                    -- השעה עכשיו בישראל
        cut timestamp;                                                          -- רביעי 17:00 של השבוע
        k text := private.phone_key(new.phone);                                 -- הטלפון בצורה אחידה
begin
  new.created_at := now(); new.status := 'new'; new.handled_by := null;         -- השרת קובע – לא השולח
  new.phone := k;                                                               -- נשמר אחיד (050..., בלי רווחים ומקפים)
  perform pg_advisory_xact_lock(hashtext('req:' || k));                         -- שתי שליחות מקבילות מאותו טלפון – אחת מחכה לשנייה
  if exists (select 1 from public.requests where phone = k and kind = new.kind
             and created_at > now() - interval '2 minutes') then                -- אותו טלפון, אותו טופס, תוך 2 דקות
    raise exception 'הבקשה כבר נשלחה. אפשר לשלוח שוב בעוד כמה דקות';
  end if;
  if (select count(*) from public.requests where phone = k
      and created_at > now() - interval '10 minutes') >= 6 then                 -- אותו טלפון: עד 6 טפסים ב-10 דקות
    raise exception 'יותר מדי בקשות מהטלפון הזה. נסו שוב בעוד כמה דקות';
  end if;
  if (select count(*) from public.requests where created_at > now() - interval '1 minute') >= 120 then -- הצפה כללית (תקרה גבוהה, שלא ייחסמו כולם בקלות)
    raise exception 'יותר מדי בקשות כרגע, נסו שוב בעוד דקה';
  end if;
  if new.kind = 'shabbat_kit' then                                              -- ערכת שבת:
    cut := date_trunc('day', il) + ((3 - extract(dow from il)::int + 7) % 7) * interval '1 day' + interval '17 hours'; -- רביעי הקרוב 17:00
    new.for_shabbat := (cut::date + 3);                                         -- השבת שאחרי אותו רביעי
    if il > cut then new.for_shabbat := new.for_shabbat + 7; end if;            -- אחרי 17:00 ברביעי → לשבת הבאה
  end if;
  return new;
end $$;

create or replace function public.request_check(p_phone text, p_kind text)     -- בדיקה לפני העלאת תמונה: "יעבור?" (שלא תישאר תמונה יתומה)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.requests where phone = private.phone_key(p_phone) and kind::text = p_kind
                 and created_at > now() - interval '2 minutes') then 'הבקשה כבר נשלחה. אפשר לשלוח שוב בעוד כמה דקות'
    when (select count(*) from public.requests where phone = private.phone_key(p_phone)
          and created_at > now() - interval '10 minutes') >= 6 then 'יותר מדי בקשות מהטלפון הזה. נסו שוב בעוד כמה דקות'
    else null end;                                                              -- ריק = אפשר לשלוח
$$;
revoke all on function public.request_check(text, text) from public;
grant execute on function public.request_check(text, text) to anon, authenticated;
