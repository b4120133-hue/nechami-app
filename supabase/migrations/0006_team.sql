-- =====================================================================
-- 0006 · מסך "צוות": מי בצוות, מה מותר לו, וקישור כניסה בוואטסאפ (בלי מייל)
-- הקישור עצמו נוצר בשרת (supabase/functions/staff-link) – כאן רק הרשימה והסנכרון.
-- =====================================================================

create or replace function public.team()                                       -- רשימת הצוות (לכל מי שבצוות)
returns table (email text, display_name text, role app_role, can_crm boolean, joined boolean, last_seen timestamptz)
  language sql stable security definer set search_path = '' as $$
  select i.email, i.display_name, i.role, i.can_crm,
         exists (select 1 from auth.users u join public.staff s on s.user_id = u.id where lower(u.email) = i.email), -- כבר נכנס?
         (select max(u.last_sign_in_at) from auth.users u where lower(u.email) = i.email)                             -- מתי נכנס לאחרונה
  from public.staff_invites i
  where (select private.is_staff())                                             -- רק צוות רואה את הרשימה
  order by i.role, i.display_name;
$$;
revoke all on function public.team() from public, anon;
grant execute on function public.team() to authenticated;

create or replace function private.sync_staff() returns trigger                -- נחמי שינתה תפקיד/גישה בהזמנה → מתעדכן גם אצל מי שכבר בפנים
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then                                                      -- הוסר מהצוות → מאבד הרשאות מיד
    delete from public.staff s using auth.users u where s.user_id = u.id and lower(u.email) = old.email;
    return old;
  end if;
  update public.staff s set role = new.role, can_crm = new.can_crm, display_name = new.display_name
  from auth.users u where s.user_id = u.id and lower(u.email) = new.email;
  return new;
end $$;
create trigger staff_invites_sync after update or delete on staff_invites
  for each row execute function private.sync_staff();

-- פונקציית השרת staff-link (supabase/functions) צריכה לקרוא מי בצוות. בפרויקט הזה טבלאות חדשות סגורות כברירת מחדל – פותחים רק קריאה.
grant select on public.staff, public.staff_invites to service_role;
