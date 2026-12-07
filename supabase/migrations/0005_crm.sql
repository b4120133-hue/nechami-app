-- =====================================================================
-- 0005 · ניהול הלקוחות בתוך המערכת
-- האפליקציה של יודי (לקוחות, הזמנות, תשלומים) נשארת כמו שהיא, ורק שומרת כאן במקום בטלפון.
-- כל לקוח / הזמנה / הגדרה = מסמך אחד (JSON), בדיוק כמו שהאפליקציה שלו כבר עובדת.
-- מידע כספי: רק נחמי (מנהלת) ומי שקיבל במפורש "גישה ללקוחות".
-- =====================================================================

-- ---------- 1. מי רשאי לראות לקוחות ----------
alter table staff add column if not exists can_crm boolean not null default false;          -- גישה לניהול הלקוחות
alter table staff_invites add column if not exists can_crm boolean not null default false;  -- נקבע כבר בהזמנה

create or replace function private.join_staff() returns trigger                 -- כשנפתח חשבון חדש (מעודכן: מעתיק גם את הגישה ללקוחות)
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.staff (user_id, display_name, role, can_crm)
  select new.id, i.display_name, i.role, i.can_crm from public.staff_invites i
  where i.email = lower(new.email)                                              -- אם המייל הוזמן
  on conflict (user_id) do nothing;                                             -- ...מצרפים לצוות
  return new;
end $$;

create or replace function private.can_crm() returns boolean                    -- "מותר לי לראות לקוחות?"
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff
                 where user_id = (select auth.uid()) and (role = 'admin' or can_crm));
$$;
grant execute on function private.can_crm() to authenticated;                   -- נקרא מתוך ההרשאות

-- ---------- 2. המסמכים של ניהול הלקוחות ----------
create table crm_docs (
  col        text not null check (col in ('customers', 'orders', 'settings')),  -- סוג: לקוח / הזמנה / הגדרה
  id         text not null check (length(id) between 1 and 80),                  -- המזהה שהאפליקציה נותנת
  doc        jsonb not null,                                                     -- כל הפרטים
  updated_at timestamptz not null default now(),                                 -- שינוי אחרון
  updated_by uuid default auth.uid() references auth.users on delete set null,   -- מי שינה
  primary key (col, id)
);
alter table crm_docs enable row level security;                                  -- בלי גישה בלי הרשאה
create policy crm_all on crm_docs for all to authenticated
  using ((select private.can_crm())) with check ((select private.can_crm()));     -- הכול – רק למורשים
grant select, insert, update, delete on crm_docs to authenticated;              -- (מוגבל בכלל שמעל)
revoke all on crm_docs from anon;                                                -- קהל: כלום
create index crm_docs_by_user on crm_docs (updated_by);                          -- לשמירה מהירה על ההרשאות

create or replace function private.touch_crm() returns trigger                  -- כל שמירה: מעדכן "מתי" ו"מי"
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid(); return new;
end $$;
create trigger crm_touch before insert or update on crm_docs
  for each row execute function private.touch_crm();

-- ---------- 3. תמונות של קמפיינים / אסמכתאות ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crm-files', 'crm-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy crm_files_read on storage.objects for select to authenticated
  using (bucket_id = 'crm-files' and (select private.can_crm()));
create policy crm_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'crm-files' and (select private.can_crm()));
