-- 0013: שירים בסגנון "🕯️ שבת וחג". בדרייב של יודי יש לסגנון הזה תיקייה (פסקול השבת שלו), ו-0011 לא כלל אותו.
alter table public.studio_music drop constraint if exists studio_music_style_check;              -- הרשימה הישנה (בלי שבת)
alter table public.studio_music add constraint studio_music_style_check                          -- הרשימה החדשה
  check (style in ('happy', 'calm', 'classic', 'piano', 'upbeat', 'shabbat'));                   -- + שבת וחג
