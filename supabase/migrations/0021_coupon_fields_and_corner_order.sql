-- 0021: קופון מסודר (חנות + הנחה בשדות נפרדים), וסדר הפינות לפי נושא. רק מוסיף ומסדר – לא מוחק כלום.
alter table public.items add column if not exists coupon_store text;            -- שם החנות
alter table public.items add column if not exists coupon_deal text;             -- מה ההנחה
alter table public.items drop constraint if exists items_coupon_text_len;
alter table public.items add constraint items_coupon_text_len check (coalesce(length(coupon_store),0) <= 60 and coalesce(length(coupon_deal),0) <= 100);

update public.corners c set sort = v.sort from (values                          -- אותן קבוצות כמו ב-src/lib/groups.ts
 ('נחמית',1),('מתכונים',2),('טיפים לבית',3),('סרטוני חיזוק',4),('חידות',5),
 ('קופונים',6),('מכירות יד 2',7),('מסירות יד 2',8),
 ('מטבח החסד',9),('השבת אבידה',10),('שידוכים',11),
 ('מחפשים עובדים ועבודה',12),('פרסומים והמלצות',13),('הגרלות',14)) v(title,sort)
where c.parent_id is null and c.title = v.title;
