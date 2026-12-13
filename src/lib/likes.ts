// "אהבתי": לב אחד לטלפון על כל פריט. בלי התחברות – לפי הקוד האקראי של הטלפון.
import { SUPABASE_KEY, SUPABASE_URL } from '../config';            // כתובת ומפתח ציבורי
import { REAL_HOST } from './api';                                // האתר האמיתי?
import { visitorId } from './presence';                           // קוד הטלפון
import { getJson, restUrl } from './rest';                        // קריאה קלה

const KEY = 'nm2:liked';                                          // מה אהבתי (בטלפון הזה)
const list = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
export const likedIds = list;                                     // כל מה שאהבתי, לפי סדר הסימון
export const isLiked = (id: string) => list().includes(id);       // סימנתי כבר?
function remember(id: string, on: boolean) {                      // זוכרים בטלפון
  try { localStorage.setItem(KEY, JSON.stringify(on ? [...new Set([...list(), id])] : list().filter((x) => x !== id))); } catch { /* חסום */ }
}

export const likeCounts = () => getJson<Record<string, number>>(restUrl('rpc/like_counts', {})); // כמה לבבות לכל פריט

export async function setLike(id: string, on: boolean): Promise<number | null> { // שולח; מחזיר את המספר העדכני
  if (!REAL_HOST()) { remember(id, on); return null; }            // אתר בדיקה: לא משנים מספרים אמיתיים
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/like_item?apikey=${encodeURIComponent(SUPABASE_KEY)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_item: id, p_visitor: visitorId(), p_on: on }),
  });
  const n = res.ok ? (await res.json()) as number | null : null;  // ריק = השרת לא קיבל
  if (n === null) throw new Error('לא נשמר');
  remember(id, on);
  return n;
}
