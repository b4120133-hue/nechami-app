-- שמות לתפילה בלי שם ובלי טלפון: רק כתיבה חופשית. השרת ממלא ערכים קבועים (העמודות חובה בטבלה),
-- ובטופס הזה אין הגבלה לפי טלפון (כולם אותו "טלפון") – רק התקרה הכללית נגד הצפה.
create or replace function private.requests_guard()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare il timestamp := now() at time zone 'Asia/Jerusalem';                    -- השעה עכשיו בישראל
        cut timestamp;                                                          -- רביעי 17:00 של השבוע
        k text;                                                                 -- הטלפון בצורה אחידה
begin
  new.created_at := now(); new.status := 'new'; new.handled_by := null;         -- השרת קובע – לא השולח
  if new.kind = 'prayer_names' then                                             -- שמות לתפילה: אנונימי
    new.name := 'שמות לתפילה'; new.phone := '000000000'; new.photo_path := null; -- ערכים קבועים (לא נשמר מי שלח)
    if (select count(*) from public.requests where created_at > now() - interval '1 minute') >= 120 then -- הצפה כללית
      raise exception 'יותר מדי בקשות כרגע, נסו שוב בעוד דקה';
    end if;
    return new;
  end if;
  k := private.phone_key(new.phone);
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
  if (select count(*) from public.requests where created_at > now() - interval '1 minute') >= 120 then -- הצפה כללית
    raise exception 'יותר מדי בקשות כרגע, נסו שוב בעוד דקה';
  end if;
  if new.kind = 'shabbat_kit' then                                              -- ערכת שבת:
    cut := date_trunc('day', il) + ((3 - extract(dow from il)::int + 7) % 7) * interval '1 day' + interval '17 hours'; -- רביעי הקרוב 17:00
    new.for_shabbat := (cut::date + 3);                                         -- השבת שאחרי אותו רביעי
    if il > cut then new.for_shabbat := new.for_shabbat + 7; end if;            -- אחרי 17:00 ברביעי → לשבת הבאה
  end if;
  return new;
end $function$;
