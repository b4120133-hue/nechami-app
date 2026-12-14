// weather: תחזית לערים מהשירות המטאורולוגי הישראלי (קובץ ציבורי, חינם; חובה לציין את המקור).
// למה צריך שרת: האתר שלהם לא מאפשר לדפדפן לקרוא ישירות. אין כאן מפתחות ואין כתיבה למסד – רק קריאה והעברה.
const SRC = 'https://ims.gov.il/sites/default/files/ims_data/xml_files/isr_cities.xml'; // התחזית היומית לערים
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, OPTIONS' }; // מותר מהאפליקציה
type Day = { date: string; min: number; max: number; code: number };          // יום אחד בעיר אחת
let saved: { at: number; body: string } | null = null;                        // נשמר חצי שעה, כדי לא להעמיס על המקור

function parse(xml: string) {                                                 // הקובץ → רשימה קטנה לפי מספר עיר
  const cities: Record<string, Day[]> = {};
  for (const loc of xml.split('<Location>').slice(1)) {                       // כל עיר
    const id = /<LocationId>(\d+)</.exec(loc)?.[1]; if (!id) continue;
    cities[id] = loc.split('<TimeUnitData>').slice(1).flatMap((d) => {        // כל יום
      const date = /<Date>(\d{4}-\d{2}-\d{2})</.exec(d)?.[1];
      const val = (n: string) => Number(new RegExp(`<ElementName>${n}</ElementName><ElementValue>(-?[\\d.]+)<`).exec(d)?.[1] ?? NaN); // ערך לפי שם
      const r = { date: date ?? '', min: val('Minimum temperature'), max: val('Maximum temperature'), code: val('Weather code') };
      return date && Number.isFinite(r.min) && Number.isFinite(r.max) && Number.isFinite(r.code) ? [r] : []; // יום חלקי – לא מחזירים
    });
  }
  return { issued: /<IssueDateTime>([^<]+)</.exec(xml)?.[1] ?? null, cities };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors }); // בדיקת הדפדפן
  const out = (body: string, status = 200) => new Response(body, { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': status === 200 ? 'public, max-age=900' : 'no-store' } });
  if (saved && Date.now() - saved.at < 1_800_000) return out(saved.body);     // יש תשובה טרייה
  try {
    const r = await fetch(SRC, { signal: AbortSignal.timeout(12_000) });      // עד 12 שניות
    if (!r.ok) throw new Error('ims ' + r.status);
    const data = parse((await r.text()).replace(/>\s+</g, '><'));             // שמות הערים לא נקראים מכאן, אז הקידוד לא משנה
    if (!Object.keys(data.cities).length) throw new Error('ims empty');
    saved = { at: Date.now(), body: JSON.stringify(data) };
    return out(saved.body);
  } catch (e) {
    console.error('weather', e);
    return saved && Date.now() - saved.at < 21_600_000 ? out(saved.body) : out('{"error":"unavailable"}', 502); // המקור נפל: תשובה של עד 6 שעות, אחרת שגיאה ברורה
  }
});
