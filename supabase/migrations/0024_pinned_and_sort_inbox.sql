-- 0024: (1) "נעוץ" – דף כללים/תבנית שמופיע ראשון בפינה (בקשה 16.12).
--       (2) סרטונים למיון: יודי מעלה, נחמי ממיינת לפינה או לזבל. מזוהים לפי source = 'sort'. רק מוסיף – לא מוחק כלום.
-- הורץ בשני חלקים (ערך חדש ב-enum לא נכנס לשימוש באותה טרנזקציה).
alter type public.item_source add value if not exists 'sort';                               -- מקור: למיון
alter table public.items add column if not exists pinned boolean not null default false;   -- נעוץ בראש הפינה
-- (חלק ב)
create index if not exists items_sort_inbox on public.items (created_at) where source = 'sort' and corner_id is null and status = 'draft'; -- מה שמחכה למיון
create index if not exists items_sort_dupe on public.items (size_bytes) where source = 'sort'; -- "כבר הועלה" לפי הגודל המדויק (השם משתנה במיון)
