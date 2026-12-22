-- התראה לקהל: השם בלי הסימון הפנימי " (תבנית)" (הסימון נשאר בבסיס, בשביל מנגנון הכפילויות)
create or replace function public.push_claim(p_item uuid, p_gap_minutes integer default 15)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare t text; ok boolean;
begin
  update public.items i set notified_at = now()                             -- מסמנים מיד (שאף קריאה שנייה לא תשלח שוב)
   where i.id = p_item and i.notified_at is null and i.status = 'published'
     and (i.expires_at is null or i.expires_at > now())                     -- כמו מה שהקהל רואה
     and exists (select 1 from public.corners c where c.id = i.corner_id and c.is_public)
  returning regexp_replace(i.title, ' \(תבנית\)$', '') into t;             -- השם כמו שהקהל רואה אותו
  if t is null then return '!not-public'; end if;                           -- לא פריט ציבורי חדש
  ok := not exists (select 1 from public.push_log l                         -- נשלחה התראה ממש עכשיו? (פרסום של כמה פריטים ברצף)
                     where l.sent > 0 and l.sent_at > now() - make_interval(mins => p_gap_minutes));
  if not ok then
    insert into public.push_log (item_id, note) values (p_item, 'מוקדם מדי – הייתה התראה לפני פחות מ-' || p_gap_minutes || ' דקות'); -- רושמים למה לא נשלח
    return '!too-soon';                                                     -- לא שולחים
  end if;
  return t;                                                                 -- השם הנקי להתראה
end $function$;
