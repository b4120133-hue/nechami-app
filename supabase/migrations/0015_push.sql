-- 0015: התראות לטלפון כשעולה תוכן חדש (Web Push). במקום הודעות התפוצה של הבוט.
-- מי שלוחצת "🔔 לקבל התראה" – הטלפון שלה נרשם כאן. כשנחמי מפרסמת פריט לקהילה – יוצאת התראה אחת לכל הרשומים.
-- הכול נגיש רק לשרת (פונקציית push). הקהל והצוות לא רואים את רשימת הרשומים ולא את המפתח.

-- ---------- 1. הרשומים ----------
create table if not exists public.push_subs (
  endpoint   text primary key check (length(endpoint) between 20 and 600),  -- הכתובת של הטלפון אצל גוגל / אפל / מוזילה
  p256dh     text not null check (length(p256dh) between 60 and 120),       -- מפתח ההצפנה של הטלפון
  auth       text not null check (length(auth) between 16 and 40),          -- סוד ההצפנה של הטלפון
  created_at timestamptz not null default now(),                            -- מתי נרשם
  last_ok    timestamptz,                                                   -- מתי הגיעה אליו התראה לאחרונה
  fails      int not null default 0                                         -- כמה פעמים ברצף לא הגיעה
);
alter table public.push_subs enable row level security;                     -- 🛡️ בלי כללים = אף אחד מבחוץ (רק השרת)
revoke all on public.push_subs from anon, authenticated;

-- ---------- 2. המפתח של השולח (VAPID) – נוצר פעם אחת בשרת ----------
create table if not exists public.push_keys (
  id         int primary key check (id = 1),                                -- שורה אחת בלבד
  jwk        jsonb not null,                                                -- המפתח (פרטי + ציבורי)
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;                     -- 🛡️ רק השרת
revoke all on public.push_keys from anon, authenticated;

-- ---------- 3. יומן שליחות (כדי לא להציף) ----------
create table if not exists public.push_log (
  id      bigint generated always as identity primary key,
  item_id uuid references public.items on delete set null,                 -- על איזה פריט
  sent_at timestamptz not null default now(),                               -- מתי
  sent    int not null default 0,                                           -- לכמה הגיע
  gone    int not null default 0,                                           -- כמה רשומים נמחקו (הסירו את האפליקציה)
  note    text                                                              -- דילוג: שבת / מוקדם מדי
);
alter table public.push_log enable row level security;                      -- 🛡️ רק השרת
revoke all on public.push_log from anon, authenticated;

-- ---------- 4. "כבר נשלחה התראה על הפריט הזה" ----------
alter table public.items add column if not exists notified_at timestamptz;  -- ריק = עוד לא
update public.items set notified_at = coalesce(published_at, now())        -- כל מה שכבר מפורסם – לא שולחים עליו עכשיו
 where status = 'published' and notified_at is null;

create or replace function private.items_notified_guard() returns trigger   -- 🛡️ רק השרת קובע "כבר נשלחה התראה" (מהאפליקציה אי אפשר לאפס ולשלוח שוב)
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;                   -- השרת / מסד – חופשי
  if tg_op = 'INSERT' then new.notified_at := null;                         -- פריט חדש – עוד לא נשלח
  else new.notified_at := old.notified_at; end if;                          -- עדכון מהאפליקציה – לא נוגע בזה
  return new;
end $$;
revoke all on function private.items_notified_guard() from public;
drop trigger if exists items_notified_guard on public.items;
create trigger items_notified_guard before insert or update on public.items
  for each row execute function private.items_notified_guard();

-- ---------- 5. "תופסים" פריט לשליחה – פעם אחת בלבד, גם אם לוחצים פעמיים ----------
create or replace function public.push_claim(p_item uuid, p_gap_minutes int default 15)
returns text                                                                -- הכותרת לשליחה, או סיבה לדילוג שמתחילה ב-"!"
language plpgsql security definer set search_path = '' as $$
declare t text; ok boolean;
begin
  update public.items i set notified_at = now()                             -- מסמנים מיד (שאף קריאה שנייה לא תשלח שוב)
   where i.id = p_item and i.notified_at is null and i.status = 'published'
     and (i.expires_at is null or i.expires_at > now())                     -- כמו מה שהקהל רואה
     and exists (select 1 from public.corners c where c.id = i.corner_id and c.is_public)
  returning i.title into t;
  if t is null then return '!not-public'; end if;                           -- לא פריט ציבורי חדש
  ok := not exists (select 1 from public.push_log l                         -- נשלחה התראה ממש עכשיו? (פרסום של כמה פריטים ברצף)
                     where l.sent > 0 and l.sent_at > now() - make_interval(mins => p_gap_minutes));
  if not ok then
    insert into public.push_log (item_id, note) values (p_item, 'מוקדם מדי – הייתה התראה לפני פחות מ-' || p_gap_minutes || ' דקות');
    return '!too-soon';
  end if;
  return t;
end $$;
revoke all on function public.push_claim(uuid, int) from public, anon, authenticated; -- 🛡️ רק השרת
grant execute on function public.push_claim(uuid, int) to service_role;

-- ---------- 6. השרת (service_role) – גישה לטבלאות ההתראות ----------
grant select, insert, update, delete on public.push_subs, public.push_keys, public.push_log to service_role; -- בפרויקט הזה ההרשאות לא ניתנות לבד
grant usage on sequence public.push_log_id_seq to service_role;
