// כניסה עם קוד במייל (בלי סיסמה). בקובץ נפרד מ-auth כדי שהמסכים יתרעננו מהר בפיתוח.
import { supabase } from './supabase';                                      // החיבור למסד

export async function sendLoginCode(email: string) {                        // שליחת קוד כניסה למייל
  const { error } = await supabase.auth.signInWithOtp({                     // Supabase שולח מייל עם קישור (ועם קוד – אם הוגדר שרת מיילים)
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: location.origin + location.pathname },       // הקישור במייל מחזיר בדיוק לאפליקציה הזאת
  });
  if (error) throw new Error(/rate|seconds/i.test(error.message)             // חסימה זמנית של Supabase על הרבה מיילים
    ? 'נשלחו יותר מדי מיילים. נסו שוב בעוד כמה דקות'
    : 'לא הצלחנו לשלוח מייל. בדקו את הכתובת ונסו שוב');
}

export async function verifyLoginCode(email: string, code: string) {        // בדיקת הקוד שהוקלד
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' }); // אם נכון – מחוברים
  if (error) throw new Error('הקוד לא נכון או שפג תוקפו. אפשר לבקש קוד חדש');
}
