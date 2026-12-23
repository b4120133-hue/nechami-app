// אנשים שונים + זמן שהייה, בלי שמות: קוד אקראי לטלפון, קוד לביקור, וכמה שניות האפליקציה הייתה על המסך.
// נספר רק באתר האמיתי ורק לקהל (כמו track). ביקור חדש = אחרי חצי שעה ברקע.
import { countable } from './api';                                // האם סופרים כאן בכלל
import { rpcBeacon } from './rest';                               // שליחה בלי להמתין
import { inApp } from './install';                                // נפתח מהאפליקציה המותקנת? (לספירת ההורדות)

const GAP = 30 * 60_000;                                          // חצי שעה ברקע = ביקור חדש
let visitor = '', visit = '';                                     // הקודים
let total = 0, since = 0, hiddenAt = 0;                           // זמן שנצבר; מאז מתי על המסך; מתי ירד לרקע

function stored(store: Storage, key: string): string {            // קוד שמור, או חדש
  try { const v = store.getItem(key) || crypto.randomUUID(); store.setItem(key, v); return v; }
  catch { return crypto.randomUUID(); }                           // זיכרון חסום → רק לביקור הזה
}
export const visitorId = () => (visitor ||= stored(localStorage, 'nm2:visitor')); // הקוד של הטלפון הזה (גם ללבבות)
function pause() { if (since) { total += Date.now() - since; since = 0; } } // עוצרים את השעון
function send() {                                                 // מדווחים כמה זמן עד עכשיו
  if (!countable()) return;                                       // בינתיים נכנסו כצוות → מפסיקים
  const ms = total + (since ? Date.now() - since : 0);
  try { sessionStorage.setItem('nm2:vs', String(ms)); } catch { /* לא קריטי */ } // רענון הדף ממשיך מאותו זמן
  rpcBeacon('visit', { p_visit: visit, p_visitor: visitor, p_seconds: Math.round(ms / 1000), p_installed: inApp() });
}

export function startPresence() {
  if (!countable() || location.hash.startsWith('#/go')) return;   // צוות / אתר בדיקה / מעבר לוואטסאפ – לא נספר
  visitorId();
  visit = stored(sessionStorage, 'nm2:visit');
  try { total = Number(sessionStorage.getItem('nm2:vs')) || 0; } catch { /* מתחילים מ-0 */ }
  if (!document.hidden) since = Date.now();
  send();                                                         // "נכנסתי"
  setTimeout(() => { if (since) send(); }, 15_000);               // ביקור קצר
  setInterval(() => { if (since) send(); }, 60_000);              // ואז פעם בדקה
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); hiddenAt = Date.now(); send(); return; } // יצאה → מדווחים ועוצרים
    if (hiddenAt && Date.now() - hiddenAt > GAP) {                // חזרה אחרי הרבה זמן → ביקור חדש
      visit = crypto.randomUUID(); total = 0;
      try { sessionStorage.setItem('nm2:visit', visit); } catch { /* לא קריטי */ }
      since = Date.now(); send(); return;
    }
    since = Date.now();
  });
}
