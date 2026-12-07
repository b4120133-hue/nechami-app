// כניסה עם קוד במייל (בלי סיסמה). בקובץ נפרד מ-auth כדי שהמסכים יתרעננו מהר בפיתוח.
import { supabase } from './supabase';                                      // החיבור למסד

export async function sendLoginCode(email: string) {                        // שליחת קוד כניסה למייל
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() }); // Supabase שולח מייל עם קוד
  if (error) throw new Error('לא הצלחנו לשלוח קוד. בדקו את המייל ונסו שוב בעוד דקה'); // הודעה ברורה
}

export async function verifyLoginCode(email: string, code: string) {        // בדיקת הקוד שהוקלד
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' }); // אם נכון – מחוברים
  if (error) throw new Error('הקוד לא נכון או שפג תוקפו. אפשר לבקש קוד חדש');
}
