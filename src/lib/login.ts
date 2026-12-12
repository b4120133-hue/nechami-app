// כניסה עם קוד במייל (בלי סיסמה). בקובץ נפרד מ-auth כדי שהמסכים יתרעננו מהר בפיתוח.
import type { EmailOtpType } from '@supabase/supabase-js';                  // סוגי קישורי כניסה
import { supabase } from './supabase';                                      // החיבור למסד
import { CLIENT_ID, loadGis } from './drive';                               // אותו חיבור ל-Google כמו באפליקציה הישנה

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

export function prepareGoogle(): Promise<void> { return loadGis(); }          // טוענים את Google מראש, כדי שהחלון ייפתח מיד בלחיצה

function askGoogleEmail(): Promise<string> {                                // פותח את חלון Google ומחזיר אישור זמני (מייל בלבד, בלי דרייב)
  return new Promise((ok, fail) => {
    window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: 'openid email', include_granted_scopes: false, // לא מצרפים הרשאת דרייב שניתנה פעם
      callback: (r: { access_token?: string }) => (r.access_token ? ok(r.access_token) : fail(new Error('לא התקבל אישור מ-Google. נסו שוב'))),
      error_callback: (e: { type?: string }) => fail(new Error(e?.type === 'popup_closed' ? 'חלון Google נסגר. נסו שוב' : 'הטלפון חסם את החלון של Google. לוחצים שוב על הכפתור')),
    }).requestAccessToken({ prompt: 'select_account' });                    // תמיד בוחרים חשבון
  });
}

export async function loginWithGoogle() {                                   // "כניסה עם גוגל"
  const token = await (window.google?.accounts ? askGoogleEmail() : loadGis().then(askGoogleEmail)); // טעון → נפתח בתוך הלחיצה
  const { data, error } = await supabase.functions.invoke('staff-google', { body: { token } }); // השרת בודק מול Google ומול רשימת הצוות
  if (error) {
    const why = await (error as { context?: Response }).context?.json?.().catch(() => null); // הסיבה מהשרת
    throw new Error(why?.error === 'not_staff' ? 'החשבון הזה לא ברשימת הצוות. בחרו חשבון אחר, או בקשו מנחמי להוסיף את המייל'
      : why?.error === 'google' ? 'Google לא אישר את הכניסה. נסו שוב' : 'הכניסה לא הצליחה. בדקו שיש אינטרנט ונסו שוב');
  }
  const { error: bad } = await supabase.auth.verifyOtp({ token_hash: data.t, type: data.ty as EmailOtpType }); // נכנסים
  if (bad) throw new Error('הכניסה לא הצליחה. נסו שוב');
}
