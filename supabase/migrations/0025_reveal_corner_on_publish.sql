-- פריט מתפרסם בתיקייה מוסתרת (למשל פרסומים › מפרסמים › לבלו) → התיקייה ומה שמעליה נפתחות לקהל לבד.
-- כך נחמי רק מאשרת, והקהל רואה. "חומרי מקור" (וכל מה שבתוכה) לעולם לא נפתחת.
create or replace function private.reveal_corner_on_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cur uuid := new.corner_id;                                                   -- מתחילים מהתיקייה של הפריט
  chain uuid[] := '{}';                                                        -- כל התיקיות בדרך למעלה
  par uuid;                                                                    -- התיקייה שמעל
begin
  if new.status <> 'published' or new.corner_id is null then return new; end if; -- רק פריט שפורסם, ויש לו תיקייה
  if tg_op = 'UPDATE' and old.status = 'published' and old.corner_id is not distinct from new.corner_id then return new; end if; -- כבר היה בקהל באותה תיקייה
  while cur is not null and array_length(chain, 1) is distinct from 10 loop    -- עולים עד הראש (לכל היותר 10 רמות)
    chain := chain || cur;                                                     -- שומרים את התיקייה
    select parent_id into par from public.corners where id = cur;              -- מי מעליה
    cur := par;
  end loop;
  if exists (select 1 from public.corners where id = any(chain) and title = 'חומרי מקור') then return new; end if; -- 🛡️ חומרי מקור – נשארים פרטיים
  update public.corners set is_public = true where id = any(chain) and not is_public; -- פותחים לקהל את מה שהיה מוסתר
  return new;
end $$;

drop trigger if exists items_reveal_corner on public.items;                    -- (התקנה חוזרת)
create trigger items_reveal_corner after insert or update of status, corner_id on public.items
  for each row execute function private.reveal_corner_on_publish();          -- אחרי כל פרסום
