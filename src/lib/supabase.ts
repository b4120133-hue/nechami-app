// חיבור למסד הנתונים (Supabase). קובץ אחד שכל האפליקציה משתמשת בו.
import { createClient } from '@supabase/supabase-js'; // הספרייה הרשמית של Supabase
import { SUPABASE_KEY, SUPABASE_URL } from '../config'; // כתובת ומפתח ציבורי
// תיאור הטבלאות המדויק ייוצר אוטומטית מהמסד (supabase gen types) ויחובר כאן

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { // יוצרים חיבור אחד לכל האפליקציה
  auth: { persistSession: true, autoRefreshToken: true },        // זוכר התחברות של מנהלים ומחדש אותה לבד
});
