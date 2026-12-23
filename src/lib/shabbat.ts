// זמני שבת לפי עיר – מועבר מהבוט (status-studio/src/calendar.ts). המקור: Hebcal (ברישיון CC BY 4.0 – חובה לציין "Hebcal.com").
// בלי ניחוש: כל זמן נבדק מול שקיעה שמחושבת כאן (נוסחת NOAA). אי-התאמה, חג צמוד או מקור לא זמין → הודעה ברורה ולא פוסטר.
// Hebcal עונה ישירות לדפדפן (CORS פתוח), אז אין צורך בשרת.
import { ext } from '../config';                                             // מהכתובת שלנו – גם Hebcal עובר דרכה (לטלפונים כשרים)

export interface City { name: string; lat: number; lon: number; candleMin: number } // עיר: מיקום + כמה דקות לפני השקיעה מדליקים
export const CITIES: City[] = ([                                              // דקות הדלקה לפי המנהג המקובל (ירושלים 40, חיפה 30, פ"ת 40)
  ['ירושלים', 31.778, 35.235, 40], ['בני ברק', 32.0809, 34.8338, 18], ['אלעד', 32.0523, 34.9512, 18], ['ביתר עילית', 31.6966, 35.1157, 18],
  ['מודיעין עילית', 31.933, 35.041, 18], ['בית שמש', 31.747, 34.988, 18], ['אשדוד', 31.804, 34.655, 18], ['פתח תקווה', 32.087, 34.887, 40],
  ['תל אביב', 32.08, 34.78, 18], ['חיפה', 32.794, 34.989, 30], ['באר שבע', 31.252, 34.791, 18], ['צפת', 32.964, 35.496, 18],
  ['נתניה', 32.329, 34.857, 18], ['רחובות', 31.894, 34.811, 18], ['אשקלון', 31.669, 34.571, 18], ['טבריה', 32.794, 35.531, 18],
  ['נתיבות', 31.423, 34.589, 18], ['קריית גת', 31.61, 34.764, 18],
] as [string, number, number, number][]).map(([name, lat, lon, candleMin]) => ({ name, lat, lon, candleMin }));
export const DEFAULT_CITIES = ['ירושלים', 'בני ברק', 'אשדוד', 'אלעד', 'ביתר עילית']; // ברירת המחדל (כמו בבוט)

export interface CityTimes { city: string; candles: string; havdalah: string; rt?: string } // שורה בפוסטר
export interface ShabbatTimes {                                               // כל מה שהפוסטר צריך
  friday: string; saturday: string; parasha?: string; hebrew: string; gregorian: string;
  cities: CityTimes[]; notes: string[];
}

const strip = (s: string) => s.replace(/[֑-ֽֿ-ׇ]/g, ''); // בלי ניקוד וטעמים
const addDays = (iso: string, n: number) => {                                 // תאריך + ימים (בלי בעיות שעון קיץ)
  const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekday = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();   // 0 = ראשון … 6 = שבת
export const gregorian = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d}.${m}.${y}`; }; // 12.12.2026

export function upcomingFriday(now = new Date()): string {                    // יום שישי הקרוב (בשבת עצמה – השבת הזו)
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // היום בישראל
  const wd = weekday(today);
  return wd === 6 ? addDays(today, -1) : addDays(today, (5 - wd + 7) % 7);
}

// ---------- שקיעה (NOAA) – רק לבקרה על המקור ----------
export function sunsetUtcMinutes(iso: string, lat: number, lon: number): number {
  const [y, m, d] = iso.split('-').map(Number);
  const rad = Math.PI / 180;
  const day = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000;        // יום בשנה
  const g = (2 * Math.PI / 365) * (day - 1 + (17 - 12) / 24);                // זווית השנה
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)); // משוואת הזמן
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g); // נטיית השמש
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl)) / rad; // זווית השעה בשקיעה
  return 720 - 4 * (lon - ha) - eq;                                          // דקות מחצות UTC
}
const utcMinutes = (at: string) => { const d = new Date(at); return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60; };

// ---------- תאריך עברי ----------
const GEM: [number, string][] = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
export function gematria(n: number): string {                                // 5787 → תשפ״ז
  let out = '', v = n % 1000;
  while (v > 0) {
    if (v === 15) { out += 'טו'; break; }                                    // לא י-ה
    if (v === 16) { out += 'טז'; break; }                                    // לא י-ו
    const [val, ch] = GEM.find(([x]) => x <= v)!; out += ch; v -= val;
  }
  return out.length === 1 ? out + '׳' : out.slice(0, -1) + '״' + out.slice(-1); // גרש / גרשיים
}
export function hebrewDate(iso: string): string {                             // כ״ג בכסלו תשפ״ז
  const d = new Date(iso + 'T12:00:00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', year: 'numeric', timeZone: 'UTC' }).formatToParts(d).map((x) => [x.type, x.value]));
  const month = new Intl.DateTimeFormat('he-u-ca-hebrew', { month: 'long', timeZone: 'UTC' }).format(d).replace(/^ב/, ''); // שם החודש בעברית
  return `${gematria(Number(p.day))} ב${month} ${gematria(Number(p.year))}`;
}

// ---------- Hebcal ----------
interface Cal { date: string; time?: string; at?: string; category: string; title: string; yomtov?: boolean } // פריט לוח (yomtov = יום טוב: אסור במלאכה)
const cache = new Map<string, Promise<Cal[]>>();                              // אותה בקשה פעם אחת בכל פתיחה
function hebcal(city: City, start: string, end: string, havdalah: string): Promise<Cal[]> { // havdalah: 'M=on' (צאת הכוכבים) או 'm=72' (ר"ת)
  const url = `https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=on&nx=on&mf=on&ss=on&mod=off&s=on&c=on&${havdalah}&b=${city.candleMin}` +
    `&geo=pos&latitude=${city.lat}&longitude=${city.lon}&tzid=Asia/Jerusalem&lg=he&i=on&start=${start}&end=${end}`; // ישראל, עברית
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      let r: Response;
      try { r = await fetch(ext(url), { signal: AbortSignal.timeout(15000) }); } // עד 15 שניות
      catch { throw new Error('אין חיבור למקור הזמנים (Hebcal). בודקים אינטרנט ומנסים שוב'); }
      if (!r.ok) throw new Error(`מקור הזמנים לא זמין כרגע (${r.status}). מנסים שוב בעוד כמה דקות`);
      const j = await r.json() as { items?: { date: string; category: string; hebrew?: string; title: string; yomtov?: boolean }[] };
      if (!j.items?.length) throw new Error('מקור הזמנים החזיר תשובה ריקה');
      return j.items.map((i) => { const t = /T(\d{2}:\d{2})/.exec(i.date); // "2026-12-11T16:01:00+02:00"
        return { date: i.date.slice(0, 10), time: t?.[1], at: t ? i.date : undefined, category: i.category, title: strip(i.hebrew ?? i.title), yomtov: i.yomtov }; });
    })();
    cache.set(url, p); p.catch(() => cache.delete(url));                     // נכשל → בפעם הבאה מנסים שוב
  }
  return p;
}

function exitOf(items: Cal[], saturday: string): Cal | undefined {         // צאת שבת: הבדלה במוצ"ש, ואם מוצ"ש הוא ערב חג – "הדלקת נרות" של החג (שהיא אחרי צאת השבת)
  return items.find((i) => i.category === 'havdalah' && i.date === saturday)
    ?? items.find((i) => i.category === 'candles' && i.date === saturday);     // (הבדיקה מול השקיעה למטה מוודאת שזה באמת אחרי צאת הכוכבים)
}

export async function shabbatTimes(names: string[], withRT: boolean, now = new Date()): Promise<ShabbatTimes> { // הזמנים לשבת הקרובה
  const cities = names.map((n) => CITIES.find((c) => c.name === n)).filter((c): c is City => !!c); // לפי הסדר שנבחר
  if (!cities.length) throw new Error('בוחרים לפחות עיר אחת');
  const friday = upcomingFriday(now), saturday = addDays(friday, 1);
  const rows: CityTimes[] = [], notes = new Set<string>();
  let parasha: string | undefined;
  for (const city of cities) {
    const items = await hebcal(city, addDays(friday, -1), addDays(friday, 2), 'M=on'); // צאת הכוכבים
    const candles = items.find((i) => i.category === 'candles' && i.date === friday);
    const hav = exitOf(items, saturday);                                      // צאת שבת (או: מוצ"ש שהוא ערב חג – ההדלקה של החג אחרי צאת השבת)
    if (!candles?.at) throw new Error(`לא התקבל זמן הדלקת נרות ל${city.name} (${gregorian(friday)})`);
    if (!hav?.at) throw new Error(`לא התקבל זמן צאת שבת ל${city.name} (${gregorian(saturday)}). מנסים שוב מאוחר יותר`);
    const before = sunsetUtcMinutes(friday, city.lat, city.lon) - utcMinutes(candles.at); // כמה דקות לפני השקיעה
    if (Math.abs(before - city.candleMin) > 4) throw new Error(`הזמן שהתקבל ל${city.name} (${candles.time}) לא מתאים לשקיעה. לא מפיקים פוסטר – מנסים שוב מאוחר יותר`);
    const after = utcMinutes(hav.at) - sunsetUtcMinutes(saturday, city.lat, city.lon); // כמה דקות אחרי השקיעה
    if (after < 20 || after > 85) throw new Error(`זמן צאת השבת שהתקבל ל${city.name} (${hav.time}) לא סביר. לא מפיקים פוסטר`);
    const row: CityTimes = { city: city.name, candles: candles.time!, havdalah: hav.time! };
    if (withRT) {                                                             // עמודת רבנו תם (72 דקות)
      const rt = exitOf(await hebcal(city, addDays(friday, -1), addDays(friday, 2), 'm=72'), saturday); // כמו למעלה, לפי 72 דקות
      if (!rt?.time) throw new Error(`לא התקבל זמן רבנו תם ל${city.name}`);
      row.rt = rt.time;
    }
    rows.push(row);
    parasha ??= items.find((i) => i.category === 'parashat' && i.date === saturday)?.title; // "פרשת וישב"
    const sunday = addDays(friday, 2);
    for (const i of items) {                                                  // מה מיוחד בשבת הזו (ובחג שצמוד לה)
      if (i.date < friday || i.date > sunday) continue;
      if (i.category === 'roshchodesh' && i.date <= saturday) notes.add(i.title);
      if (i.category === 'holiday' && i.date === saturday) notes.add(i.title.split(':')[0]); // חג בשבת עצמה (גם חנוכה וכו')
      if (i.category === 'holiday' && i.yomtov && i.date === friday) notes.add(`ערב שבת: ${i.title.split(':')[0]}`); // חג ביום שישי
      if (i.category === 'holiday' && i.yomtov && i.date === sunday && hav.category === 'candles') notes.add(`במוצאי שבת נכנס: ${i.title.split(':')[0]}`); // חג ביום ראשון
      if (i.category === 'mevarchim') notes.add('שבת מברכים');
    }
  }
  return { friday, saturday, parasha, hebrew: hebrewDate(saturday), gregorian: `${gregorian(friday)}–${gregorian(saturday)}`, cities: rows, notes: [...notes].slice(0, 3) };
}
