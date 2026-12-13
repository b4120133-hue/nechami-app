// פרסום מתוזמן: "יעלה לבד ביום ובשעה". השעות תמיד לפי שעון ישראל, גם אם הטלפון בחו"ל.
import type { Item } from './types';                              // תיאור פריט

const TZ = 'Asia/Jerusalem';
export function ilLocal(d: Date | string): string {               // רגע → "2026-12-14T07:00" בשעון ישראל (לשדה תאריך)
  return new Date(d).toLocaleString('sv-SE', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }).replace(' ', 'T');
}
export function ilToIso(local: string): string {                  // "2026-12-14T07:00" בשעון ישראל → רגע מדויק למסד
  const guess = Date.parse(local + ':00Z');                       // כאילו זה שעון עולמי
  const off = (t: number) => Date.parse(ilLocal(new Date(t)) + ':00Z') - t; // ההפרש של ישראל ברגע הזה (קיץ / חורף)
  return new Date(guess - off(guess - off(guess))).toISOString();
}
export const when = (iso: string) => new Date(iso).toLocaleString('he-IL', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }); // "יום ב׳, 14.12, 07:00"

const HOURS: [RegExp, string][] = [                               // לפי תחילת השם: באיזו שעה עולה
  [/^בוקר טוב/, '07:00'], [/^שבת שלום/, '10:00'], [/^משהו מעניין/, '12:00'], [/^יצירה עם נחמית/, '16:00'], [/^לילה טוב/, '20:30'],
];
export interface Plan { id: string; title: string; at: string }   // פריט אחד בתזמון
export function planByTitle(items: Item[], now = new Date()): Plan[] { // "בוקר טוב 14.12.26 – …" → 14.12 בשעה 7:00. רק תאריכים שעוד לא עברו
  const out: Plan[] = [], used = new Set<string>(), today = ilLocal(now);
  for (const i of items) {
    if (i.status !== 'draft' || i.publish_at || !i.corner_id || !i.storage_path) continue; // רק טיוטה שהקובץ שלה אצלנו, ועוד לא תוזמנה
    const hour = HOURS.find(([r]) => r.test(i.title))?.[1];       // סוג מוכר?
    const d = i.title.match(/(\d{2})\.(\d{2})\.(?:20)?(\d{2})(?!\d)/); // התאריך שבשם
    if (!hour || !d) continue;
    const at = `20${d[3]}-${d[2]}-${d[1]}T${hour}`;
    const day = new Date(at.slice(0, 10) + 'T12:00:00Z').getUTCDay(); // 5 = שישי, 6 = שבת
    if (Number.isNaN(day) || at <= today || used.has(at)) continue; // תאריך שגוי / כבר עבר / כבר יש אחד לאותה שעה
    if ((day === 5 && hour > '13:00') || (day === 6 && hour < '20:00')) continue; // ערב שבת ושבת – לא עולה
    used.add(at); out.push({ id: i.id, title: i.title, at });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));            // לפי הסדר
}
