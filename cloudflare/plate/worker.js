// Worker "להגיש בצלחת": צילום אוכל (גם בקופסה) → אותו אוכל בצלחת, עם FLUX.2 של Cloudflare (בקשת המפעיל 24.12, חובר לאפליקציה 29.12).
// בלי מפתחות חיצוניים: משתמשים במנוע התמונות של Cloudflare דרך החיבור (binding) של ה-Worker עצמו.
// רק צוות מחובר: הכניסה של המשתמש נבדקת מול המסד, ורק מי שברשימת הצוות מקבל תמונה.

const SUPA = 'https://iaexoqubblgancpjhbgz.supabase.co';                      // המסד
const KEY = 'sb_publishable_H3UJ04jqM5XOVe2QbNLwbQ_ksdzxBTJ';                 // המפתח הציבורי (כמו באפליקציה)
const MODEL = '@cf/black-forest-labs/flux-2-dev';                             // מנוע עריכת התמונות
const PROMPT = 'Use the reference photo. This is an exact transfer, not a new dish: do not invent, cook, bake, roast or fry anything, and keep raw or fresh food (like salads) looking raw and fresh exactly as in the photo. Ignore any text, stickers or logos drawn over the photo. Take the exact same food from it (same shape of every piece, same coating, same colours and texture, same amount look) and serve one generous portion on a plain white ceramic plate. Remove every box, container, lid, pot or tray. Do not add herbs, greens, cheese, sauce or any garnish that is not in the photo. Real home dining table, light wood, warm natural window daylight, soft shadows, shot with a phone from about 45 degrees, natural slight imperfection and grain, not glossy, not CGI. No text, no hands, no people.'; // ההוראות
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; // מהאפליקציה בדפדפן

async function isStaff(auth) {                                                // האם הכניסה שייכת לאיש צוות?
  if (!auth.startsWith('Bearer ')) return false;                              // אין כניסה
  const h = { apikey: KEY, authorization: auth };                             // הכניסה של המשתמש עצמו
  const u = await fetch(SUPA + '/auth/v1/user', { headers: h });               // מי זה?
  if (!u.ok) return false;                                                    // כניסה לא תקפה
  const id = (await u.json())?.id;                                            // מזהה המשתמש
  if (!id) return false;                                                      // אין מזהה
  const r = await fetch(SUPA + '/rest/v1/staff?select=role&user_id=eq.' + encodeURIComponent(id), { headers: h }); // ברשימת הצוות?
  if (!r.ok) return false;                                                    // תקלה = לא מאשרים
  const rows = await r.json();                                                // השורות
  return Array.isArray(rows) && rows.some((x) => !!x.role);                    // יש תפקיד = צוות
}

export default {
  async fetch(req, env) {                                                     // כל בקשה
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors }); // בדיקת דפדפן
    if (req.method !== 'POST') return new Response('POST only', { status: 405, headers: cors }); // רק שליחה
    if (!(await isStaff(req.headers.get('authorization') || ''))) return new Response('not allowed', { status: 401, headers: cors }); // רק צוות מחובר
    const inForm = await req.formData();                                       // התמונה שנשלחה
    const img = inForm.get('image');                                           // הקובץ
    if (!img || typeof img === 'string' || img.size > 8 * 1048576) return new Response('bad image', { status: 400, headers: cors }); // עד 8MB
    const extra = String(inForm.get('extra') || '').slice(0, 600);             // שם המנה והמצרכים מהמתכון (לא חובה)
    const fd = new FormData();                                                 // הבקשה למנוע
    fd.append('prompt', PROMPT + (extra ? ' The dish in the photo is (use this only to recognise what is there, never add anything that is not visible): ' + extra : ''));            // הוראות
    fd.append('input_image_0', img, 'in.jpg');                                 // התמונה של נחמי
    fd.append('width', String(inForm.get('width') || 1024));                   // רוחב
    fd.append('height', String(inForm.get('height') || 1280));                 // גובה (אנכי)
    const fr = new Response(fd);                                               // אריזה כ-multipart
    let out;                                                                   // תשובת המנוע
    try { out = await env.AI.run(MODEL, { multipart: { body: fr.body, contentType: fr.headers.get('content-type') } }); } // מריצים
    catch (e) { return new Response(JSON.stringify({ error: /limit|quota|neuron|429/i.test(String(e)) ? 'limit' : 'engine' }), { status: 502, headers: { ...cors, 'content-type': 'application/json' } }); } // נגמרה המכסה היומית / תקלה
    const b64 = out?.image;                                                    // התמונה (base64)
    if (!b64) return new Response(JSON.stringify({ error: 'no image' }), { status: 502, headers: { ...cors, 'content-type': 'application/json' } }); // לא חזרה תמונה
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));            // לבינארי
    return new Response(bin, { headers: { ...cors, 'content-type': 'image/jpeg' } }); // מחזירים תמונה
  },
};
