// transcribe: תמלול בענן לסטודיו (בקשת 15.12 – שיעבוד בכל טלפון, בלי מנוע כבד על הטלפון).
// הסטודיו שולח קטע שמע (WAV, base64) → כאן שולחים ל-Gemini עם המפתח של יודי (סוד GEMINI_API_KEY, לא יוצא החוצה) → מחזירים את התשובה כמו שהיא.
// פעולות:  ping – האם יש מפתח (בלי לפנות לגוגל);  run – תמלול קטע אחד. רק צוות מחובר.
import { createClient } from 'npm:@supabase/supabase-js@2';                     // הספרייה של Supabase

const MODEL = 'gemini-3.5-transcribe';                                          // אותו מודל שהסטודיו של יודי משתמש בו
const MAX_B64 = 8 * 1048576;                                                    // עד 8MB לקטע (בערך 4 דקות שמע)
const cors = {                                                                  // מותר לקרוא מהסטודיו בדפדפן
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                     // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function isStaff(req: Request): Promise<boolean> {                        // רק נחמי והעורכים
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''); // הטוקן של המשתמש
  if (!token) return false;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); // מפתח השרת
  const { data: u } = await admin.auth.getUser(token);                         // מי זה (השרת בודק את הטוקן)
  if (!u?.user) return false;
  const { data } = await admin.from('staff').select('role').eq('user_id', u.user.id).maybeSingle(); // יש לו תפקיד?
  return !!data;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors }); // בדיקה מקדימה של הדפדפן
  if (req.method !== 'POST') return out({ error: 'POST only' }, 405);
  const key = Deno.env.get('GEMINI_API_KEY') ?? '';                              // המפתח של יודי (סוד בשרת)
  let b: { action?: string; audio?: string };
  try { b = await req.json(); } catch { return out({ error: 'bad json' }, 400); }
  if (!(await isStaff(req))) return out({ error: 'staff only' }, 401);          // לא צוות → לא
  if (b.action === 'ping') return out({ ready: key.length > 20 });               // יש מפתח?
  if (b.action !== 'run') return out({ error: 'unknown action' }, 400);
  if (!key) return out({ error: 'no key' }, 503);                                // עוד לא הוגדר מפתח
  const audio = typeof b.audio === 'string' ? b.audio : '';                      // השמע
  if (!audio || audio.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(audio.slice(0, 200))) return out({ error: 'bad audio' }, 413);
  const body = { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: audio } }] }],  // כמו בסטודיו
    generationConfig: { audioTranscriptionConfig: { languageCodes: ['he-IL'], wordTimestamp: true, /* בלי mode: SMART – גוגל לא מקבל אותו יחד עם זמני מילים */ customVocabulary: ['נחמי', 'הקהילה של נחמי'] } } };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { // לגוגל
    method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));                                    // התשובה
  if (!r.ok) return out({ error: (j as { error?: { message?: string } }).error?.message ?? `HTTP ${r.status}` }, r.status === 429 ? 429 : 502); // שגיאה – בלי המפתח
  return out(j);                                                                 // התמלול כמו שגוגל החזיר
});
