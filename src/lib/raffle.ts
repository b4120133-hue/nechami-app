// הגרלה עם קישור אישי: הרשמה, הקישור של כל משתתפת, וספירת מי שנכנס דרכו. הכול דרך פונקציות במסד (בלי גישה לטבלאות).
import { SUPABASE_KEY, SUPABASE_URL } from '../config';           // כתובת ומפתח ציבורי
import { countable } from './api';                               // סופרים רק קהל, רק באתר האמיתי
import { rpcBeacon } from './rest';                               // שליחה בלי להמתין
import { visitorId } from './presence';                           // הקוד האקראי של הטלפון

export interface RaffleInfo { open: boolean; title: string; prize: string; rules: string; ends_at: string | null; per_signup: number; per_friend: number }
const KEY = 'nm2:raffle';                                         // הקוד האישי, שמור בטלפון

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> { // קריאה לפונקציה במסד, עם תשובה
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}?apikey=${encodeURIComponent(SUPABASE_KEY)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const body = await res.json().catch(() => null);                // התשובה (או השגיאה)
  if (!res.ok) throw new Error(body?.message && /[א-ת]/.test(body.message) ? body.message : 'אין חיבור כרגע. נסו שוב'); // הודעה בעברית מהמסד, או כללית
  return body as T;
}

export const raffleInfo = () => rpc<RaffleInfo>('raffle_info');  // פתוחה? פרס? כללים?
export const myCode = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } }; // כבר נרשמתי בטלפון הזה?
export async function joinRaffle(name: string, phone: string): Promise<string> { // הרשמה → הקוד האישי
  const r = await rpc<{ code: string }>('raffle_join', { p_name: name, p_phone: phone, p_visitor: visitorId() });
  try { localStorage.setItem(KEY, r.code); } catch { /* לא נשמר – יוצג רק עכשיו */ }
  return r.code;
}
export const myTickets = (code: string) => rpc<{ friends: number; tickets: number } | null>('raffle_mine', { p_code: code }); // כמה כרטיסים יש לי
export const shareLink = (code: string) => `${location.origin}${location.pathname}?r=${code}`; // הקישור האישי (נפתח בבית האפליקציה)

export function catchRef() {                                      // נכנסו דרך קישור אישי? סופרים פעם אחת ומנקים את הכתובת
  const u = new URL(location.href), code = u.searchParams.get('r');
  if (!code) return;
  if (/^[0-9a-f]{7}$/i.test(code) && countable()) rpcBeacon('raffle_ref', { p_code: code.toLowerCase(), p_visitor: visitorId() }); // רק קהל, רק באתר האמיתי
  u.searchParams.delete('r'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); // הכתובת נקייה (לא נספר שוב ברענון)
}
