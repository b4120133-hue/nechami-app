// החשבון של התהילים בלי ציור ובלי מסד: איזה פרק היום, וחלוקת הפסוקים לדפים. קובץ נפרד כדי שאפשר לבדוק אותו לבד.
export interface Teh { id: string; kind: 'chapter'; start: number; startDate?: string | null; endDate?: string | null; days: number[]; offset?: number; theme?: string; font?: string;
  nikud?: boolean; nums?: boolean; shem?: string; maxSize?: number; top?: number; bottom?: number; color?: string | null; footer?: string; title?: string; sent?: string; u?: number; [k: string]: unknown }
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // תאריך בטלפון
export const todayYmd = () => ymd(new Date());
export function gem(n: number): string {                          // מספר → אותיות (קז, קח…)
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], hund = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = hund[Math.floor(n / 100)] || ''; const r = n % 100;
  s += r === 15 ? 'טו' : r === 16 ? 'טז' : tens[Math.floor(r / 10)] + ones[r % 10];
  return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
}

function count(t: Teh, d: Date): { cnt: number; today: boolean } | null { // מספר היום בסדרה (רק בימים שנבחרו)
  const s = new Date((t.startDate || ymd(new Date())) + 'T00:00:00'), e = new Date(ymd(d) + 'T00:00:00');
  if (e < s || (t.endDate && ymd(d) > t.endDate)) return null;
  let cnt = 0; for (const x = new Date(s); x <= e; x.setDate(x.getDate() + 1)) if (t.days[x.getDay()]) cnt++;
  return { cnt, today: !!t.days[e.getDay()] };
}
const chapterFor = (t: Teh, d: Date) => { const c = count(t, d); if (!c) return null; const k = c.today ? c.cnt - 1 : c.cnt; return { skip: !c.today, ch: ((t.start - 1 + k + (t.offset || 0)) % 150 + 150) % 150 + 1 }; };
const inRange = (t: Teh, d: Date) => { const x = ymd(d); return (!t.startDate || x >= t.startDate) && (!t.endDate || x <= t.endDate); };

export function todaysChapters(t: Teh, now = new Date()): number[] { // אילו פרקים היום (ביום ראשון – גם של שבת, בקשת נחמי 20.12)
  if (now.getDay() === 6) return [];                              // בשבת לא מעלים
  const a = chapterFor(t, now), yesterday = new Date(now.getTime() - 864e5); // הפרק של היום, ואתמול (שבת)
  const shab = now.getDay() === 0 && !!t.days[6] && inRange(t, yesterday); // ראשון, ושבת בסדרה → גם הפרק של שבת
  const out: number[] = [];                                       // הרשימה – קודם שבת, אחר כך היום
  if (shab) { const b = chapterFor(t, yesterday); if (b && !b.skip) out.push(b.ch); } // הפרק של שבת
  if (a && !a.skip) out.push(a.ch);                               // הפרק של היום
  return out;
}

export const STOP_119 = 119;                                      // פרק קי״ט ארוך מדי לסטטוס – במקומו דף "תעצרו רגע"

export function split(R: { h: number }[], cap: number): number[][] {     // מילוי דף אחרי דף עד הגובה cap
  const pages: number[][] = []; let cur: number[] = [], hh = 0;    // הדפים, הדף הנוכחי והגובה שלו
  R.forEach((r, i) => { if (cur.length && hh + r.h > cap) { pages.push(cur); cur = []; hh = 0; } cur.push(i); hh += r.h; }); // פסוק לא נכנס → דף חדש
  if (cur.length) pages.push(cur); return pages;                   // הדף האחרון
}
export function balance(R: { h: number }[], max: number): number[][] { // אותו מספר דפים, אבל הפסוקים מחולקים שווה ביניהם
  const n = split(R, max).length; if (n < 2) return split(R, max); // דף אחד – אין מה לאזן
  let lo = Math.max(...R.map((r) => r.h)), hi = max;               // הגובה הכי קטן לדף שעדיין נותן n דפים
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (split(R, mid).length <= n) hi = mid; else lo = mid; } // חיפוש בינארי
  return split(R, hi);                                             // דפים מלאים בערך באותה מידה
}
