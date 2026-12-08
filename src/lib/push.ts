// התראות לטלפון ("🔔 לקבל התראה כשעולה משהו חדש"). בלי ספריית Supabase – קריאה ישירה לפונקציה push בשרת.
// אנדרואיד / מחשב: עובד בדפדפן. אייפון: רק אחרי "הוספה למסך הבית" (מגבלה של אפל, iOS 16.4 ומעלה).
import { SUPABASE_URL } from '../config';                         // כתובת השרת

const FN = `${SUPABASE_URL}/functions/v1/push`;                   // הפונקציה בשרת

async function call(body: object): Promise<Record<string, unknown>> { // קריאה לשרת → JSON (או שגיאה בעברית)
  let r: Response;
  try { r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error('אין חיבור כרגע. נסו שוב בעוד רגע'); }
  const j = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok) throw new Error(String(j.error ?? 'לא הצלחנו. נסו שוב'));
  return j;
}

export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // אייפון / אייפד
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true; // נפתח מהמסך הבית

export type PushState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on'; // מה מציגים
export async function pushState(): Promise<PushState> {           // מצב הטלפון הזה
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return isIos() && !installed() ? 'ios-install' : 'unsupported'; // אייפון בדפדפן → קודם להוסיף למסך הבית
  if (Notification.permission === 'denied') return 'denied';      // חסמה בעבר – רק מהגדרות הדפדפן
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

const toBytes = (b64: string) => {                                // base64url → בתים (המפתח של השרת)
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export async function subscribePush(): Promise<void> {            // "🔔 לקבל התראה" – חייב לקרות מתוך לחיצה
  const perm = await Notification.requestPermission();            // חלון "לאפשר התראות?" של הטלפון
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'ההתראות חסומות בטלפון. אפשר לפתוח בהגדרות הדפדפן' : 'לא אושר');
  const reg = (await navigator.serviceWorker.getRegistration()) ?? await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`); // העובד ברקע (בגרסת פיתוח – נרשם עכשיו)
  await navigator.serviceWorker.ready;                            // מחכים שיהיה פעיל
  const { key } = await call({ action: 'key' }) as { key: string }; // המפתח הציבורי של השרת
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }); // רישום אצל גוגל / אפל / מוזילה
  try { await call({ action: 'subscribe', sub: sub.toJSON() }); }  // שומרים בשרת (והשרת שולח התראת "מעולה!" לבדיקה)
  catch (e) { await sub.unsubscribe().catch(() => {}); throw e; }  // לא נשמר → מבטלים גם בטלפון, שלא ייראה "פעיל" כשהוא לא
}

export async function unsubscribePush(): Promise<void> {          // ביטול
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await call({ action: 'unsubscribe', sub: { endpoint: sub.endpoint } }).catch(() => {}); // השרת – אם אפשר
  await sub.unsubscribe();                                        // הטלפון – תמיד
}

export function notifyPublished(itemId: string) {                 // צוות: אחרי פרסום לקהילה → התראה לרשומים (לא מחכים, לא מפילים כלום)
  import('./supabase').then(({ supabase }) =>                     // מחובר – עם הזהות של הצוות
    supabase.functions.invoke('push', { body: { action: 'notify', item: itemId } }))
    .catch(() => {});                                             // לא הצליח – הפריט פורסם בכל מקרה
}
