-- 0020: קוד קופון לפריט, וחלוקת המתכונים: "של נחמית" ו"של נחמי" (בקשת נחמי, 14.12). רק מוסיף – לא מוחק כלום.
alter table public.items add column if not exists coupon_code text;             -- הקוד שהקהל מעתיק (ריק = לא קופון)
alter table public.items drop constraint if exists items_coupon_len;
alter table public.items add constraint items_coupon_len check (coupon_code is null or length(trim(coupon_code)) between 1 and 40);

insert into public.corners (parent_id, title, icon, sort)                        -- שתי פינות-משנה, ראשונות בתוך מתכונים
select p.id, v.title, v.icon, v.sort from public.corners p,
  (values ('מתכונים של נחמית', '👩‍🍳', -2), ('מתכונים של נחמי', '💜', -1)) v(title, icon, sort)
where p.title = 'מתכונים' and p.parent_id is null on conflict do nothing;
