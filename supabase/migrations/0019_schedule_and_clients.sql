-- 0019 · פרסום מתוזמן + בקשה מהקהל שהופכת ללקוח
alter table public.items add column publish_at timestamptz;                     -- מתי לפרסם לבד (ריק = לא מתוזמן)
alter table public.items add column publish_quiet boolean not null default false; -- בלי התראה לטלפונים (ברכות יומיות)
create index items_due on public.items (publish_at) where publish_at is not null; -- מה הגיע זמנו

create or replace function private.items_schedule_guard() returns trigger       -- 🛡️ רק מנהלת מתזמנת (עורך לא עוקף את האישור)
  language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'draft' then new.publish_at := null; end if;                 -- פורסם / נשלח לאישור / הורד → אין תזמון
  if (select auth.uid()) is not null and not (select private.is_admin()) then
    new.publish_at := null; new.publish_quiet := false;                         -- עורך נגע בפריט → צריך לתזמן מחדש
  end if;
  return new;
end $$;
create trigger items_schedule_guard before insert or update on public.items for each row execute function private.items_schedule_guard();

create or replace function public.schedule_items(p_list jsonb) returns integer  -- תזמון כמה פריטים יחד: [{id, at:"2026-12-14 07:00"}] בשעון ישראל; at ריק = ביטול
  language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  update public.items i
     set publish_at = x.at::timestamp at time zone 'Asia/Jerusalem', publish_quiet = x.at is not null
    from jsonb_to_recordset(p_list) as x(id uuid, at text)
   where i.id = x.id and i.status = 'draft' and i.corner_id is not null;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.schedule_items(jsonb) from public, anon;
grant execute on function public.schedule_items(jsonb) to authenticated;

create or replace function public.publish_due() returns table (id uuid, quiet boolean) -- מפרסם את מה שהגיע זמנו (רק השרת קורא לזה)
  language plpgsql security definer set search_path = '' as $$
begin
  update public.items i set publish_at = null                                   -- ברכה שפספסה את השעה (שבת / חג / תקלה) – לא עולה באיחור
   where i.status = 'draft' and i.publish_at <= now() and (
     (i.publish_quiet and i.publish_at < now() - interval '6 hours')
     or i.corner_id is null or i.expires_at <= now()                            -- בלי פינה / כבר לא בתוקף / קובץ בדרייב הפרטי – אי אפשר לפרסם, נשאר טיוטה
     or (i.storage_path is null and i.drive_file_id is not null));
  return query
    update public.items i set status = 'published', published_to = array['community']
     where i.status = 'draft' and i.publish_at <= now() and i.corner_id is not null
       and (i.storage_path is not null or i.drive_file_id is null)              -- קובץ ישן בדרייב הפרטי – לא (הקהל לא יוכל לראות)
       and (i.expires_at is null or i.expires_at > now())
    returning i.id, i.publish_quiet;
end $$;
revoke all on function public.publish_due() from public, anon, authenticated;
grant execute on function public.publish_due() to service_role;

create or replace function public.request_to_client(p_request uuid, p_note text default '') returns json -- בקשה → לקוח (או הלקוח הקיים עם אותו טלפון)
  language plpgsql security definer set search_path = '' as $$
declare r public.requests; c record; num int;
begin
  if not (select private.is_admin()) then raise exception 'רק מנהלת' using errcode = '42501'; end if;
  select * into r from public.requests where id = p_request;
  if r.id is null then raise exception 'הבקשה לא נמצאה' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtext('crm:new'));                           -- שלא ייווצרו שני לקוחות עם אותו מספר
  select d.doc->>'num' as num, d.doc->>'name' as name into c from public.crm_docs d
   where d.col = 'customers' and r.phone in (private.phone_key(coalesce(d.doc->>'phone', '')), private.phone_key(coalesce(d.doc->>'phone2', ''))) limit 1;
  if found then return json_build_object('num', c.num, 'name', c.name, 'existed', true); end if; -- כבר לקוח – לא משנים כלום
  if not exists (select 1 from public.crm_docs where col = 'customers') then    -- הלקוחות הישנים עוד לא הועברו → המספרים יתנגשו
    raise exception 'קודם מעבירים לכאן את הלקוחות הקיימים (בדף הבית)' using errcode = 'P0002';
  end if;
  select coalesce(max((d.doc->>'num')::numeric), 0)::int + 1 into num from public.crm_docs d where d.col = 'customers' and d.doc->>'num' ~ '^\d{1,8}$';
  insert into public.crm_docs (col, id, doc) values ('customers', 'req_' || r.id,
    jsonb_build_object('num', num, 'name', r.name, 'phone', r.phone, 'notes', left(coalesce(p_note, ''), 2000), 'createdAt', (extract(epoch from now()) * 1000)::bigint));
  return json_build_object('num', num, 'name', r.name, 'existed', false);
end $$;
revoke all on function public.request_to_client(uuid, text) from public, anon;
grant execute on function public.request_to_client(uuid, text) to authenticated;

select cron.schedule('publish-due', '*/5 * * * *', $c$                          -- כל 5 דקות: יש משהו שהגיע זמנו? קוראים לשרת (הוא בודק שבת וחג)
  select net.http_post(
    url := 'https://iaexoqubblgancpjhbgz.supabase.co/functions/v1/push',
    body := '{"action":"due"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 120000)
  where exists (select 1 from public.items where publish_at <= now() and status = 'draft')
$c$);
