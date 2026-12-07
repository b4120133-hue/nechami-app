// כניסה עם קוד במייל (בלי סיסמה). בקובץ נפרד מ-auth כדי שהמסכים יתרעננו מהר בפיתוח.
import type { EmailOtpType } from '@supabase/supabase-js';                  // סוגי קישורי כניסה
import { supabase } from './supabase';                                      // החיבור למסד

export async function sendLoginCode(email: string) {                        // שליחת קוד כניסה למייל
  const { error } = await supabase.auth.signInWithOtp({                     // Supabase שולח מייל עם קישור (ועם קוד – אם הוגדר שרת מיילים)
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false }, // חוזר לאפליקציה; לא פותח חשבון למייל זר
  });
  if (error) throw new Error(/rate|seconds/i.test(error.message)             // חסימה זמנית של Supabase על הרבה מיילים
    ? 'נשלחו יותר מדי מיילים. נסו שוב בעוד כמה דקות'
    : /signup|not allowed|not found/i.test(error.message)                     // למייל הזה אין חשבון (עוד לא נכנס אף פעם)
    ? 'למייל הזה עוד אין כניסה. מבקשים מנחמי קישור כניסה בוואטסאפ'
    : 'לא הצלחנו לשלוח מייל. בדקו את הכתובת ונסו שוב');
}

export async function verifyLoginCode(email: string, code: string) {        // בדיקת הקוד שהוקלד
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' }); // אם נכון – מחוברים
  if (error) throw new Error('הקוד לא נכון או שפג תוקפו. אפשר לבקש קוד חדש');
}

export async function loginWithPastedLink(text: string) {                   // מדביקים את קישור הוואטסאפ (לאייפון עם האפליקציה על המסך)
  const m = text.match(/[?&]t=([^&#\s]+)&ty=([a-z_]+)/);                    // מוציאים את האסימון מהקישור
  if (!m) throw new Error('זה לא נראה כמו קישור כניסה. מעתיקים את כל הקישור מהוואטסאפ');
  const { error } = await supabase.auth.verifyOtp({ token_hash: decodeURIComponent(m[1]), type: m[2] as EmailOtpType }); // נכנסים
  if (error) throw new Error('הקישור כבר שומש או שעבר זמנו. בקשו קישור חדש');
}
