// חיבור למסד הנתונים (Supabase). קובץ אחד שכל האפליקציה משתמשת בו.
import { createClient } from '@supabase/supabase-js'; // הספרייה הרשמית של Supabase
import { SUPABASE_KEY, SUPABASE_URL } from '../config'; // כתובת ומפתח ציבורי
// תיאור הטבלאות המדויק ייוצר אוטומטית מהמסד (supabase gen types) ויחובר כאן

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { // יוצרים חיבור אחד לכל האפליקציה
  auth: {
    persistSession: true, autoRefreshToken: true,                // זוכר התחברות של מנהלים ומחדש אותה לבד
    flowType: 'pkce',                                            // הקישור במייל חוזר עם ?code= ולא עם # – לא מתנגש בניווט של האפליקציה
    detectSessionInUrl: true,                                    // כשחוזרים מהמייל – מתחברים לבד
  },
});

if (location.search.includes('code=')) {                         // חזרנו מקישור במייל:
  supabase.auth.getSession().finally(() => {                     // אחרי שההתחברות נקלטה –
    history.replaceState(null, '', location.pathname + location.hash); // מנקים את הקוד מהכתובת (שלא יישאר בהיסטוריה)
  });
}
