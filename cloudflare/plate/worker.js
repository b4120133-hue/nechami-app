// Worker "להגיש בצלחת": צילום אוכל (גם בקופסה) → אותו אוכל בצלחת, עם FLUX.2 של Cloudflare (בקשת המפעיל 24.12).
// בלי מפתחות חיצוניים: משתמשים במנוע התמונות של Cloudflare דרך החיבור (binding) של ה-Worker עצמו.
// בשלב הניסוי – רק עם מפתח בדיקה זמני (נשמרת כאן רק טביעת האצבע שלו). אחר כך – רק צוות מחובר.

const TEST_HASH = '98f5db852140dacce25c2d302245ad6b64547f0d96107a1064f5075683296f75'; // טביעת אצבע של מפתח הבדיקה (המפתח עצמו רק במחשב)
const MODEL = '@cf/black-forest-labs/flux-2-dev';                             // מנוע עריכת התמונות
const PROMPT = 'Use the reference photo. Take the exact same food from it (same shape of every piece, same coating, same colours and texture, same amount look) and serve one generous portion on a plain white ceramic plate. Remove every box, container, lid, pot or tray. Do not add herbs, greens, cheese, sauce or any garnish that is not in the photo. Real home dining table, light wood, warm natural window daylight, soft shadows, shot with a phone from about 45 degrees, natural slight imperfection and grain, not glossy, not CGI. No text, no hands, no people.'; // ההוראות
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-plate-test, authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; // מהאפליקציה בדפדפן

async function sha(t) {                                                       // טביעת אצבע SHA-256
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); // חישוב
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); // כטקסט
}

export default {
  async fetch(req, env) {                                                     // כל בקשה
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors }); // בדיקת דפדפן
    if (req.method !== 'POST') return new Response('POST only', { status: 405, headers: cors }); // רק שליחה
    const t = req.headers.get('x-plate-test') || '';                           // מפתח בדיקה
    if (!t || (await sha(t)) !== TEST_HASH) return new Response('not allowed', { status: 401, headers: cors }); // רק מורשה
    const inForm = await req.formData();                                       // התמונה שנשלחה
    const img = inForm.get('image');                                           // הקובץ
    if (!img || typeof img === 'string' || img.size > 8 * 1048576) return new Response('bad image', { status: 400, headers: cors }); // עד 8MB
    const extra = String(inForm.get('extra') || '').slice(0, 300);             // הערה קצרה (לא חובה)
    const fd = new FormData();                                                 // הבקשה למנוע
    fd.append('prompt', PROMPT + (extra ? ' Also: ' + extra : ''));            // הוראות
    fd.append('input_image_0', img, 'in.jpg');                                 // התמונה של נחמי
    fd.append('width', String(inForm.get('width') || 1024));                   // רוחב
    fd.append('height', String(inForm.get('height') || 1280));                 // גובה (אנכי)
    const fr = new Response(fd);                                               // אריזה כ-multipart
    const out = await env.AI.run(MODEL, { multipart: { body: fr.body, contentType: fr.headers.get('content-type') } }); // מריצים
    const b64 = out?.image;                                                    // התמונה (base64)
    if (!b64) return new Response(JSON.stringify({ error: 'no image' }), { status: 502, headers: { ...cors, 'content-type': 'application/json' } }); // לא חזרה תמונה
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));            // לבינארי
    return new Response(bin, { headers: { ...cors, 'content-type': 'image/jpeg' } }); // מחזירים תמונה
  },
};
