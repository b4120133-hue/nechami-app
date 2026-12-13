-- 0018 · "אהבתי": לב אחד לכל טלפון על כל פריט, בלי התחברות ובלי שמות
create table public.likes (
  item_id    uuid not null references public.items on delete cascade,           -- על מה (נמחק עם הפריט)
  visitor    uuid not null,                                                     -- הקוד האקראי של הטלפון
  created_at timestamptz not null default now(),                                -- מתי
  primary key (item_id, visitor)                                                -- אי אפשר פעמיים
);
create index likes_recent on public.likes (created_at);                         -- הגנה מהצפה
alter table public.likes enable row level security;                             -- אין גישה ישירה
revoke all on public.likes from anon, authenticated;                            -- רק דרך הפונקציות

create or replace function public.like_item(p_item uuid, p_visitor uuid, p_on boolean default true) returns integer -- לב / ביטול; מחזיר כמה יש עכשיו
  language plpgsql security definer set search_path = '' as $$
begin
  if p_visitor is null or not exists (select 1 from public.items i join public.corners c on c.id = i.corner_id
      where i.id = p_item and i.status = 'published' and c.is_public and (i.expires_at is null or i.expires_at > now())) then return null; end if; -- רק מה שהקהל רואה
  if p_on then
    if (select count(*) from public.likes where created_at > now() - interval '1 minute') >= 300 then return null; end if; -- הצפה
    insert into public.likes (item_id, visitor) values (p_item, p_visitor) on conflict do nothing;
  else
    delete from public.likes where item_id = p_item and visitor = p_visitor;    -- רק הלב של הטלפון הזה
  end if;
  return (select count(*)::int from public.likes where item_id = p_item);
end $$;
revoke all on function public.like_item(uuid, uuid, boolean) from public;
grant execute on function public.like_item(uuid, uuid, boolean) to anon, authenticated;

create or replace function public.like_counts() returns json                    -- כמה לבבות לכל פריט שהקהל רואה
  language sql stable security definer set search_path = '' as $$
  select coalesce(json_object_agg(x.item_id, x.n), '{}'::json) from (
    select l.item_id, count(*) n from public.likes l
    join public.items i on i.id = l.item_id and i.status = 'published' and (i.expires_at is null or i.expires_at > now())
    join public.corners c on c.id = i.corner_id and c.is_public
    group by l.item_id) x
$$;
revoke all on function public.like_counts() from public;
grant execute on function public.like_counts() to anon, authenticated;
