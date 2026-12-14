// קריאות של הקהל (לא מחובר) ישר למסד, בלי ספריית Supabase: בקשת GET פשוטה.
// המפתח הציבורי עובר בכתובת (‎&apikey=) ולא בכותרת – כך הדפדפן לא שולח "בקשת בדיקה" (preflight) לפני כל קריאה,
// וזה חוסך סבב שלם ברשת איטית. ההרשאות (RLS) במסד מסננות לקהל: רק מפורסם, בתוקף, בפינה ציבורית.
import { SUPABASE_KEY, SUPABASE_URL } from '../config';         // כתובת ומפתח ציבורי
export { HOME_URLS, ITEM_FIELDS, restUrl, NEW_LIMIT } from './rest-urls';  // הכתובות עצמן (קובץ נקי)

declare global { interface Window { __nmPre?: Record<string, Promise<Response>> } } // בקשות שהתחילו כבר ב-index.html

export async function getJson<T>(url: string): Promise<T> {      // קריאה אחת → JSON (או שגיאה בעברית)
  const early = window.__nmPre?.[url];                            // התחילה כבר ב-index.html?
  if (early) delete window.__nmPre![url];                         // משתמשים בה פעם אחת בלבד
  const res = await (early ? early.catch(() => fetch(url)) : fetch(url)); // נכשלה מוקדם – מנסים שוב רגיל
  if (!res.ok) {                                                  // המסד החזיר שגיאה
    const body = await res.json().catch(() => null) as { message?: string } | null; // הפירוט (אם יש)
    throw new Error(body?.message ?? `שגיאה בטעינה (${res.status})`); // הודעה למסך
  }
  return res.json() as Promise<T>;                                // הנתונים
}

export function rpcBeacon(fn: string, args: Record<string, unknown>) { // קריאה לפונקציה במסד "שולחים ושוכחים" (ספירת כניסות)
  fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}?apikey=${encodeURIComponent(SUPABASE_KEY)}`, { // הכתובת + המפתח הציבורי
    method: 'POST',                                               // שליחה (בלי keepalive – בטלפונים ישנים הוא נחסם עם JSON)
    headers: { 'Content-Type': 'application/json' },              // גוף JSON
    body: JSON.stringify(args),                                   // הפרמטרים
  }).then(() => {}, () => {});                                    // לא מחכים ולא מפילים כלום
}
