-- טופס חדש לקהל: "שמות לתפילה". נחמי אוספת שמות ומתפללת עליהם במקומות קדושים ובקברי צדיקים.
-- הבקשות נכנסות לתיבת "בקשות מהקהל" (סגורה לצוות בלבד), ושם יש כפתור להעתיק את כל השמות.
alter table public.requests drop constraint requests_kind_check;               -- הרשימה הישנה של סוגי הטפסים
alter table public.requests add constraint requests_kind_check check (kind in ( -- אותה רשימה + שמות לתפילה
  'business_ad', 'yad2_paid', 'yad2_free', 'shidduch', 'lost', 'found', 'shabbat_kit', 'volunteer',
  'prayer_names'));                                                             -- חדש: שמות לתפילה
