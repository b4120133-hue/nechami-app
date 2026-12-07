// חיבור למסד הנתונים (Supabase). קובץ אחד שכל האפליקציה משתמשת בו.
import { createClient, type EmailOtpType } from '@supabase/supabase-js'; // הספרייה הרשמית של Supabase
import { SUPABASE_KEY, SUPABASE_URL } from '../config'; // כתובת ומפתח ציבורי
// תיאור הטבלאות המדויק ייוצר אוטומטית מהמסד (supabase gen types) ויחובר כאן

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { // יוצרים חיבור אחד לכל האפליקציה
  auth: {
    persistSession: true, autoRefreshToken: true,                // זוכר התחברות של מנהלים ומחדש אותה לבד
    flowType: 'pkce',                                            // הקישור במייל חוזר עם ?code= ולא עם # – לא מתנגש בניווט של האפליקציה
    detectSessionInUrl: true,                                    // כשחוזרים מהמייל – מתחברים לבד
  },
});

// כניסה מקישור בוואטסאפ (נוצר במסך "צוות"): ‎?t=...&ty=...  → מאמתים פעם אחת ומנקים את הכתובת.
// מחזיר הודעת שגיאה בעברית (אם הקישור ישן / כבר שומש), או null.
export const cameFromLink = new URLSearchParams(location.search).has('t'); // נפתחנו מקישור כניסה?
export const linkLogin: Promise<string | null> = (async () => {
  const q = new URLSearchParams(location.search);                 // מה יש בכתובת
  const t = q.get('t'), ty = q.get('ty');                         // האסימון וסוגו
  if (!t || !ty) return null;                                     // לא הגענו מקישור כזה
  history.replaceState(null, '', location.pathname + location.hash); // מוחקים מהכתובת מיד (חד-פעמי, שלא יישאר בהיסטוריה)
  const { error } = await supabase.auth.verifyOtp({ token_hash: t, type: ty as EmailOtpType }); // נכנסים
  return error ? 'קישור הכניסה כבר שומש או שעבר זמנו. בקשו קישור חדש' : null;
})();

if (location.search.includes('code=')) {                         // חזרנו מקישור במייל:
  supabase.auth.getSession().finally(() => {                     // אחרי שההתחברות נקלטה –
    history.replaceState(null, '', location.pathname + location.hash); // מנקים את הקוד מהכתובת (שלא יישאר בהיסטוריה)
  });
}
