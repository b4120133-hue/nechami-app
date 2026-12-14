// תחזית מזג האוויר לדף היומי. המקור: השירות המטאורולוגי הישראלי, דרך פונקציית השרת weather. בלי ניחוש: חסר נתון → הודעה ולא דף.
import { supabase } from './supabase';                            // הקריאה נשלחת עם הכניסה של הצוות
import { ilLocal } from './schedule';

export const W_CITIES: [string, string][] = [['ירושלים', '510'], ['תל אביב והמרכז', '402'], ['אשדוד', '114'], ['חיפה', '115'], ['צפת', '507'], ['טבריה', '202'],
  ['באר שבע', '513'], ['אילת', '520'], ['לוד והסביבה', '204'], ['נצרת', '207'], ['עפולה', '209'], ['בית שאן', '203']]; // השם בדף ← מספר העיר במקור
export const W_DEFAULT = ['ירושלים', 'תל אביב והמרכז', 'אשדוד', 'חיפה', 'צפת', 'באר שבע', 'אילת'];
export type Sky = 'sun' | 'part' | 'cloud' | 'rain' | 'storm' | 'snow' | 'haze' | 'wind'; // איזה ציור
const CODES: Record<number, [string, Sky]> = {                    // קודי השירות המטאורולוגי
  1010: ['סופות חול', 'haze'], 1020: ['סופות רעמים', 'storm'], 1060: ['שלג', 'snow'], 1070: ['שלג קל', 'snow'], 1080: ['גשם ושלג', 'snow'], 1140: ['גשום', 'rain'], 1160: ['ערפל', 'haze'],
  1220: ['מעונן חלקית', 'part'], 1230: ['מעונן', 'cloud'], 1250: ['בהיר', 'sun'], 1260: ['רוחות', 'wind'], 1270: ['הביל', 'haze'], 1300: ['קרה', 'snow'], 1310: ['חם', 'sun'], 1320: ['קר', 'cloud'],
  1510: ['סוער', 'storm'], 1520: ['שלג כבד', 'snow'], 1530: ['ייתכן גשם', 'rain'], 1540: ['ייתכן גשם', 'rain'], 1560: ['גשם קל', 'rain'], 1570: ['אובך', 'haze'], 1580: ['חם מאוד', 'sun'], 1590: ['קר מאוד', 'cloud'],
};
export interface CityDay { city: string; min: number; max: number; text: string; sky: Sky }
export interface Forecast { date: string; cities: CityDay[]; tip: string }
export const addDay = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); // תאריך + ימים
export const dayName = (d: string) => ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת'][new Date(d + 'T12:00:00Z').getUTCDay()];
export const ilToday = (now = new Date()) => ilLocal(now).slice(0, 10);

export function tipFor(c: CityDay[]): string {                    // מה נחמית אומרת – לפי התחזית עצמה
  const has = (...s: Sky[]) => c.some((x) => s.includes(x.sky));
  if (has('snow')) return 'להתלבש חם חם!';
  if (c.some((x) => x.sky === 'storm')) return 'סוער! מטרייה ומעיל';
  if (c.filter((x) => x.sky === 'rain').length * 2 >= c.length) return 'לא לשכוח מטרייה!';
  if (has('rain')) return 'מטרייה קטנה בתיק';
  if (has('haze')) return 'אוויר מאובק, לשתות מים';
  const avg = c.reduce((t, x) => t + x.max, 0) / c.length;
  return avg >= 30 ? 'חם! לשתות הרבה מים' : avg >= 22 ? 'איזה יום נעים!' : avg >= 16 ? 'לקחת סוודר ליתר ביטחון' : 'קר! מעיל וכוס תה';
}
export async function forecast(names: string[], date: string): Promise<Forecast> {
  let j: { cities: Record<string, { date: string; min: number; max: number; code: number }[]> };
  try {
    const { data, error } = await supabase.functions.invoke('weather', { method: 'GET', timeout: 15000 }); // עד 15 שניות
    if (error || !data?.cities) throw 0;
    j = data;
  } catch { throw new Error('התחזית לא זמינה כרגע. בודקים אינטרנט ומנסים שוב בעוד כמה דקות'); }
  const cities = W_CITIES.filter(([n]) => names.includes(n)).map(([city, id]): CityDay => {
    const d = j.cities?.[id]?.find((x) => x.date === date), c = d && CODES[d.code]; // היום הנכון, ומצב מוכר
    if (!d || !c) throw new Error(`עוד אין תחזית ל${city} לתאריך הזה. מנסים שוב מאוחר יותר`);
    return { city, min: Math.round(d.min), max: Math.round(d.max), text: c[0], sky: c[1] };
  });
  if (!cities.length) throw new Error('בוחרים לפחות עיר אחת');
  return { date, cities, tip: tipFor(cities) };
}
