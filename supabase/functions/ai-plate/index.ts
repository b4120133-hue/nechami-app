// ai-plate: צילום אוכל (גם בקופסה/סיר) → אותו אוכל בדיוק מוגש בצלחת יפה (בקשת המפעיל 24.12, ג'מיני מ-29.12).
// לא ממציאים כלום: אותה מנה, אותה צורה וצבע, בלי תוספות וקישוטים. נחמי בוחרת אם להשתמש בתוצאה או במקור.
// המפתח: GEMINI_PLATE_KEY – מפתח נפרד עם חיוב לפי שימוש (כך ש-ai-format נשאר על המפתח החינמי של יודי). רק צוות מחובר.
import { createClient } from 'npm:@supabase/supabase-js@2';                     // הספרייה של Supabase

const MODELS = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image-preview']; // מודל עריכה מהיר (שניות) וזול; השני – רק אם הראשון לא זמין
const MAX_B64 = 10 * 1048576;                                                  // עד 10MB תמונה
const cors = {                                                                  // מותר לקרוא מהאפליקציה בדפדפן
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                     // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function allowed(req: Request): Promise<boolean> {                        // מי מורשה
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''); // כניסת צוות
  if (!token) return false;                                                     // אין כניסה
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: u } = await admin.auth.getUser(token);                         // מי זה
  if (!u?.user) return false;                                                   // לא מחובר
  const { data } = await admin.from('staff').select('role').eq('user_id', u.user.id).maybeSingle(); // יש לו תפקיד?
  return !!data;                                                                // רק צוות
}

const PROMPT = `Edit this photo. This is a faithful transfer, not a new dish: take the exact food that is in it and serve it on a plate.
What you DO:
- Find the food in the photo (it may be inside a box, plastic container, pot, pan or tray, and may be behind condensation).
- Keep the food IDENTICAL: same kind of food, same shape and size of pieces, same colours, same coating and crumbs, same texture, same amount look.
- If it is raw or fresh (salad, vegetables, fruit), it stays raw and fresh exactly as in the photo.
What you DO NOT do:
- Do not change the dish into anything else, do not cook, bake, roast, fry or brown anything.
- Ignore any text, captions, stickers or logos drawn over the photo; they are not part of the food and must not appear.
- Do NOT add any ingredient, garnish, herbs, greens, cheese, sauce or decoration that is not already in the photo.
The result:
- Remove the container, box, lid, pot or tray completely. Show one generous serving on a single plain white ceramic plate.
- Setting (make it inviting and interesting, like a real home food photo): a beautifully set real table - a linen napkin, a glass, a small bowl or a wooden board, maybe a vase or a window behind, softly out of focus. Warm natural window daylight, shallow depth of field. The props are around the plate only, never on the food.
- It must look like a real photo taken by a good home cook with a phone: natural light and shadows, slight imperfection, real grain. Not glossy, not CGI, not "perfect AI".
- No people, no hands, no text, no logos, no watermarks.
- Output a vertical photo, the plate centred, seen from about 45 degrees.`;

Deno.serve(async (req) => {                                                     // כל בקשה
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });   // בדיקת דפדפן
  if (req.method !== 'POST') return out({ error: 'method' }, 405);              // רק POST
  if (!(await allowed(req))) return out({ error: 'staff only' }, 401);          // רק מורשים
  const key = Deno.env.get('GEMINI_PLATE_KEY');                                 // המפתח של הצלחת (עם חיוב לפי שימוש)
  if (!key) return out({ error: 'no key' }, 500);                               // לא הוגדר
  const b = await req.json().catch(() => ({})) as { image?: { mime?: string; data?: string }; extra?: string }; // התמונה
  const img = b.image;                                                          // תמונה אחת
  if (!img?.data || img.data.length > MAX_B64) return out({ error: 'too big or empty' }, 413); // גודל
  if (!/^image\/(jpeg|png|webp)$/.test(img.mime ?? '') || !/^[A-Za-z0-9+/=]+$/.test(img.data.slice(0, 200))) return out({ error: 'bad image' }, 400); // סוג
  const extra = typeof b.extra === 'string' ? b.extra.slice(0, 600) : '';       // שם המנה והמצרכים מהמתכון (לא חובה)
  const about = extra ? `\nThe dish in the photo is: ${extra}\nUse this only to recognise what is there. Never add anything that is not visible in the photo.` : ''; // עוזר לזהות, לא להוסיף
  const parts = [{ text: PROMPT + about }, { inlineData: { mimeType: img.mime, data: img.data } }]; // הוראות + תמונה
  const body = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['IMAGE'], temperature: 0.2, imageConfig: { aspectRatio: '4:5' } } }); // תמונה אנכית, כמה שפחות "יצירתיות"
  let last = '';                                                                // השגיאה האחרונה
  for (const m of MODELS) {                                                     // המודל הראשון שעובד
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body });
    const j = await r.json().catch(() => ({})) as { error?: { message?: string }; candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] };
    if (r.status === 404 || r.status === 400 && /not (found|supported)/i.test(j.error?.message ?? '')) { last = j.error?.message ?? 'not found'; continue; } // אין מודל כזה – הבא
    if (r.status === 429) { last = j.error?.message ?? 'quota'; continue; }     // אין מכסה למודל הזה – מנסים את הבא
    if (!r.ok) return out({ error: j.error?.message ?? `HTTP ${r.status}` }, r.status === 429 ? 429 : 502); // שגיאה (בלי המפתח)
    const pic = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData; // התמונה שחזרה
    if (!pic?.data) { last = 'no image from ' + m; continue; }                   // לא חזרה תמונה – הבא
    return out({ model: m, image: { mime: pic.mimeType ?? 'image/png', data: pic.data } }); // מחזירים לאפליקציה
  }
  return out({ error: last || 'no model' }, 502);                               // אף מודל לא עבד
});
