// חיפוש נוח: מאיזה חודש / יום כל פריט, סדר התוצאות (החודש הנוכחי קודם), והתעלמות מגרש ("ג'וניורס" = "ג׳וניורס" = "גוניורס").
import type { Item } from './types';
import { ilLocal } from './schedule';                             // שעון ישראל

export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const QUOTES = /['"`׳״‘’“”]/g;                                     // כל סוגי הגרש והמירכאות
export const norm = (s: string) => s.toLowerCase().replace(QUOTES, '').replace(/\s+/g, ' ').trim(); // לצורך השוואה בלבד
export const words = (q: string) => norm(q).split(' ').filter(Boolean); // מילות החיפוש
export const matches = (title: string, q: string) => { const t = norm(title); return words(q).every((w) => t.includes(w)); }; // כל המילים מופיעות, בכל סדר
export const likeWord = (w: string) => '%' + w.replace(/[%_\\,()]/g, '').split('').join('%') + '%'; // למסד: רחב (גם אם יש גרש באמצע); הסינון המדויק כאן, ב-matches

export function dayOf(title: string): string | null {             // "בוקר טוב 14.12.26" → 2026-12-14
  const d = title.match(/(?<!\d)(\d{2})\.(\d{2})\.(?:20)?(\d{2})(?!\d)/);
  return d && +d[2] >= 1 && +d[2] <= 12 && +d[1] >= 1 && +d[1] <= 31 ? `20${d[3]}-${d[2]}-${d[1]}` : null;
}
const monthIn = (title: string) => MONTHS.findIndex((m) => new RegExp(`(^|[^א-ת])[בלמ]?${m}($|[^א-ת])`).test(title)); // שם חודש כמילה שלמה
export const hasMonth = (title: string) => monthIn(title) >= 0 || !!dayOf(title);
export function monthOf(i: Pick<Item, 'title' | 'published_at' | 'created_at'>): string { // "2026-12" – לפי השם, ואם אין: לפי מתי עלה
  const day = dayOf(i.title); if (day) return day.slice(0, 7);
  const made = ilLocal(i.published_at ?? i.created_at).slice(0, 7), m = monthIn(i.title);
  if (m < 0) return made;
  const y = /(?<!\d)(20\d{2})(?!\d)/.exec(i.title)?.[1];          // שנה בשם?
  if (y) return `${y}-${String(m + 1).padStart(2, '0')}`;
  const [my, mm] = made.split('-').map(Number), gap = m + 1 - mm; // בלי שנה: הקרובה ביותר להעלאה (הועלה בדצמבר "ינואר" → השנה הבאה)
  return `${my + (gap < -6 ? 1 : gap > 6 ? -1 : 0)}-${String(m + 1).padStart(2, '0')}`;
}
export const monthName = (ym: string) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`; // "דצמבר 2026"

export function byMonth<T extends Pick<Item, 'title' | 'published_at' | 'created_at'>>(items: T[], now = new Date()): { month: string; items: T[] }[] { // קבוצות: החודש הנוכחי, ואז מהחדש לישן
  const today = ilLocal(now).slice(0, 10), cur = today.slice(0, 7), map = new Map<string, T[]>();
  for (const i of items) { const m = monthOf(i); map.set(m, [...(map.get(m) ?? []), i]); }
  const rank = (i: T) => { const d = dayOf(i.title); return !d ? 1 : d >= today ? 0 : 2; }; // היום והלאה, בלי תאריך, ומה שעבר
  const sort = (a: T, b: T) => { const r = rank(a) - rank(b); if (r) return r; const x = dayOf(a.title) ?? '', y = dayOf(b.title) ?? ''; return rank(a) === 2 ? y.localeCompare(x) : x.localeCompare(y); };
  return [...map].map(([month, l]) => ({ month, items: [...l].sort(sort) }))
    .sort((a, b) => Number(b.month === cur) - Number(a.month === cur) || b.month.localeCompare(a.month));
}
export const isPinned = (i: Pick<Item, 'title'>) => i.title.startsWith('📌'); // 📌 בתחילת השם = תמיד ראשון (דפים קבועים)
