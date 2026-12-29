// Worker ב-Cloudflare: כל האפליקציה דרך כתובת אחת שלנו (nechami-app.com), כדי שמסנני טלפונים כשרים יאשרו רק אותה.
// אין כאן שום סוד: רק מעבירים בקשות הלאה, כמו שהן. המפתח הציבורי והכניסה עוברים בכותרות של הבקשה עצמה.
//
//   nechami-app.com / www.nechami-app.com  → הדף עצמו (GitHub Pages, ‎/nechami-app/...). הכתובת הישנה לא משתנה בכלל.
//   api.nechami-app.com/...                → המסד (Supabase): נתונים, כניסה, פונקציות, אחסון/סרטונים, realtime (websocket).
//   api.nechami-app.com/_plate             → "להגיש בצלחת" (ה-Worker nechami-plate, דרך חיבור פנימי).
//   api.nechami-app.com/_x/<שירות>/...     → שירותים חיצוניים קבועים בלבד (תמונות גוגל, זמני שבת, תהילים) – לא "פרוקסי פתוח".

const PAGES = 'https://b4120133-hue.github.io';                 // איפה הדף יושב היום
const BASE = '/nechami-app/';                                    // התיקייה של האפליקציה (כמו base ב-vite.config.ts)
const SUPABASE = 'https://iaexoqubblgancpjhbgz.supabase.co';     // המסד
const EXTERNAL = {                                               // שירותים חיצוניים מותרים (אותה רשימה כמו ext() ב-src/config.ts)
  lh3: 'https://lh3.googleusercontent.com/',                     // תמונות גיבוי מגוגל
  hebcal: 'https://www.hebcal.com/',                             // זמני שבת וחגים
  sefaria: 'https://www.sefaria.org/',                           // פרקי תהילים
};
const HOP = ['host', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'x-forwarded-proto', 'x-real-ip']; // כותרות של Cloudflare שלא מעבירים הלאה

export default {
  async fetch(request, env) {                                    // כל בקשה שמגיעה לכתובת שלנו
    const url = new URL(request.url);                            // מה ביקשו
    if (url.hostname.startsWith('api.') && url.pathname === '/_plate' && env?.PLATE) return env.PLATE.fetch(request); // "להגיש בצלחת" → ה-Worker של הצלחת (גם מטלפון כשר)
    if (url.hostname.startsWith('api.')) return api(request, url); // המסד והשירותים
    return site(request, url);                                   // הדף עצמו
  },
};

async function site(request, url) {                              // הדף: מעבירים ל-GitHub Pages באותה תיקייה בדיוק
  if (url.pathname === '/' || url.pathname === '') return Response.redirect(`${url.origin}${BASE}${url.search}`, 302); // כתובת ריקה → לאפליקציה
  if (!url.pathname.startsWith(BASE)) return new Response('לא נמצא', { status: 404 }); // רק תיקיית האפליקציה (לא אתרים אחרים של החשבון)
  const rest = url.pathname.slice(BASE.length);                  // הנתיב בתוך תיקיית האפליקציה
  const fresh = rest === '' || rest === 'index.html' || rest === 'sw.js' || rest.endsWith('.webmanifest'); // קבצים שמשתנים בכל פרסום (בלי חותמת בשם)
  const hashed = rest.startsWith('assets/');                     // קבצי בנייה עם חותמת בשם – לא משתנים לעולם
  const res = await fetch(PAGES + url.pathname + url.search, { // אותו נתיב ב-GitHub Pages
    method: request.method, headers: clean(request.headers), redirect: 'manual', // הפניות עוברות כמו שהן
    cf: fresh ? { cacheTtl: 0, cacheEverything: false } : undefined, // קבצים משתנים: לא שומרים אצל Cloudflare, תמיד מ-GitHub
  });
  const out = new Response(res.body, res);                       // מעתיקים כדי שאפשר לשנות כותרות
  const loc = out.headers.get('location');                       // הפניה (למשל תיקייה בלי / בסוף)?
  if (loc && loc.startsWith(PAGES)) out.headers.set('location', url.origin + loc.slice(PAGES.length)); // נשארים בכתובת שלנו
  if (res.ok && fresh) out.headers.set('cache-control', 'no-cache'); // הטלפון בודק כל פעם אם יש גרסה חדשה (במקום לחכות 4 שעות)
  if (res.ok && hashed) out.headers.set('cache-control', 'public, max-age=31536000, immutable'); // קבצים קבועים: נשמרים בטלפון, טעינה מהירה
  return out;                                                    // הדף והקבצים
}

async function api(request, url) {                               // המסד והשירותים
  const ext = url.pathname.match(/^\/_x\/([a-z0-9]+)\/(.*)$/);   // ‎/_x/<שירות>/<נתיב>
  if (ext) {                                                     // שירות חיצוני
    const base = EXTERNAL[ext[1]];                               // רק מהרשימה
    if (!base || request.method !== 'GET' && request.method !== 'HEAD') return new Response('לא מותר', { status: 403 }); // שום דבר אחר
    const res = await fetch(base + ext[2] + url.search, { method: request.method, headers: { accept: request.headers.get('accept') || '*/*' } }); // בלי עוגיות/כניסה – רק קריאה
    const out = new Response(res.body, res);                     // מעתיקים
    out.headers.set('access-control-allow-origin', '*');         // הדפדפן מרשה לקרוא (גם לשמירת התמונות בזיכרון)
    out.headers.delete('set-cookie');                            // לא מעבירים עוגיות של אתרים אחרים
    return out;
  }
  const target = SUPABASE + url.pathname + url.search;           // אותו נתיב בדיוק במסד (‎/rest/v1, /auth/v1, /storage/v1, /functions/v1, /realtime/v1)
  const init = { method: request.method, headers: clean(request.headers), redirect: 'manual' }; // כל הכותרות (מפתח, כניסה, Range לסרטונים, Upgrade ל-websocket)
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body; // גוף הבקשה (טפסים, העלאות) – בזרימה, בלי לאגור
  const res = await fetch(target, init);                         // שולחים למסד. websocket: התשובה (101) כבר מחוברת ועוברת כמו שהיא
  if (res.status === 101) return res;                            // realtime – מחזירים את החיבור עצמו
  return new Response(res.body, res);                            // כל השאר: גוף בזרימה (סרטונים 206 עם Range), כותרות CORS של Supabase נשארות
}

function clean(h) {                                              // עותק של הכותרות בלי אלה של Cloudflare
  const out = new Headers(h);                                    // עותק
  for (const k of HOP) out.delete(k);                            // מוחקים
  return out;
}
