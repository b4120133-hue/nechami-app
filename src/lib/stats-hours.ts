// כניסות לפי יום ולפי שעה (שעון ישראל) + כמה הורידו את האפליקציה, למסך "כמה נכנסו".
// הכול מגיע מסוכם מהשרת (visit_series, רק למנהלת) – בלי שום פרט מזהה.
import { supabase } from './supabase';                                     // החיבור לשרת

export interface SeriesDay { day: string; visits: number; people: number; installed: number } // יום אחד
export interface SeriesHour { hour: number; range: number; today: number }  // שעה אחת: בכל הטווח ורק היום
export interface Series {                                                  // מה שהשרת מחזיר
  days: SeriesDay[];                                                       // כל יום בטווח (גם ימים ריקים)
  hours: SeriesHour[];                                                     // 24 שעות
  installs: { all: number; week: number; today: number; since: string | null }; // הורדות; since = מתי התחלנו לספור
}

export function israelDay(d: Date = new Date()): string {                 // התאריך בישראל: "2026-12-23"
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
}

export async function visitSeries(days: 14 | 30): Promise<Series> {        // מביא את הסיכום לטווח
  const { data, error } = await supabase.rpc('visit_series', { p_days: days });
  if (error) throw error;                                                  // אין חיבור / אין הרשאה → המסך מסתדר בלי
  const s = data as Series;                                                // הצורה שהשרת מחזיר
  const hours = Array.from({ length: 24 }, (_, h) =>                       // תמיד 24 שעות מסודרות, גם אם חסרה שעה
    s.hours?.find((x) => x.hour === h) ?? { hour: h, range: 0, today: 0 });
  return { days: s.days ?? [], hours, installs: s.installs ?? { all: 0, week: 0, today: 0, since: null } };
}
