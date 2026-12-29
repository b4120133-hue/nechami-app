-- ברכות (בוקר טוב / לילה טוב / ערב טוב) לא נכנסות ל"חדש" (בקשת המפעיל 29.12). נשארות בפינה שלהן. הוחל על השרת 29.12.
create or replace function public.greetings_off_new() returns trigger language plpgsql as $$
begin
  if new.title ~ '^(בוקר טוב|לילה טוב|ערב טוב)' then new.off_new := true; end if; -- ברכה → לא ב"חדש"
  return new;                                                                      -- שאר הפריט כמו שהוא
end $$;
drop trigger if exists greetings_off_new on public.items;                          -- התקנה מחדש בלי כפילות
create trigger greetings_off_new before insert on public.items for each row execute function public.greetings_off_new(); -- רק בהכנסה: אפשר עדיין להחזיר ידנית
update public.items set off_new = true where off_new = false and title ~ '^(בוקר טוב|לילה טוב|ערב טוב)'; -- הברכות שכבר היו שם
