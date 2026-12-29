// ai-format: ה-AI מסדר תוכן לתבנית (בקשת 17.12 – שנחמי תעשה לבד, בלי המחשב של שכי).
// recipe     – מתכון (טקסט מודבק ו/או צילומי מתכון) → שם, מצרכים, שלבים, טיפ… בלי להמציא כלום.
// compliment – צילומי מסך של הודעות וואטסאפ → רק הטקסט של ההודעות, בלי שמות ובלי מספרי טלפון.
// המפתח הוא של יודי (סוד GEMINI_API_KEY בשרת, לא יוצא החוצה). רק צוות מחובר.
import { createClient } from 'npm:@supabase/supabase-js@2';                     // הספרייה של Supabase

const MODELS = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3-flash-preview', 'gemini-flash-lite-latest']; // מנסים לפי הסדר: מה שקיים אצל גוגל (29.12: 2.5/3 כבר לא קיימים)
const MAX_B64 = 12 * 1048576;                                                   // עד 12MB תמונות בבקשה אחת
const cors = {                                                                  // מותר לקרוא מהאפליקציה בדפדפן
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                     // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function isStaff(req: Request): Promise<boolean> {                        // רק נחמי והעורכים
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: u } = await admin.auth.getUser(token);                         // מי זה
  if (!u?.user) return false;
  const { data } = await admin.from('staff').select('role').eq('user_id', u.user.id).maybeSingle(); // יש לו תפקיד?
  return !!data;
}

const RECIPE = `את/ה עוזר/ת לנחמי לסדר מתכון בתבנית קבועה. קיבלת מתכון (טקסט ו/או צילומים).
חוקים מחייבים:
- לא ממציאים שום דבר. כל מצרך, כמות ושלב רק מהמקור. מה שלא כתוב – נשאר ריק.
- שומרים על הניסוח של נחמי. מותר רק לקצר מעט, לתקן שגיאות כתיב ולחלק לשלבים.
- title: שם המנה, קצר (עד 22 תווים אם אפשר).
- subtitle: שורה קצרה אחת מהמקור (למשל למי זה מתאים). אם אין – ריק.
- ingredients: שורה לכל מצרך עם הכמות. אם יש קבוצות (לבצק / למלית) – שורת כותרת שמתחילה ב-#, למשל "#לבצק".
- steps: שלבי ההכנה, משפט או שניים לכל שלב, בלי מספרים.
- tip: טיפ אחד אם כתוב במקור, אחרת ריק.
- meta: זמן · קושי · כמות – רק מה שכתוב במקור, מופרד ב" · ". אם אין – ריק.
- שברים כותבים 1/2, 1/4, 3/4. קיצורים: ג', דק', כף, כפית.`;

const COMPLIMENT = `קיבלת צילומי מסך של שיחות וואטסאפ. אלה הודעות שאנשים שלחו לנחמי (מחמאות ותודות).
החזר/י רק את ההודעות של האנשים שכתבו לה (לא את התשובות של נחמי עצמה, שמופיעות בצד הירוק/ימני).
חוקים מחייבים:
- את הטקסט מעתיקים בדיוק כמו שהוא, כולל אימוג'ים. מותר רק לתקן שגיאת כתיב ברורה.
- מוחקים: שמות של אנשים פרטיים, מספרי טלפון, כתובות, שעות ותאריכים של ההודעה.
- כמה בועות רצופות מאותו אדם = הודעה אחת (מחברים עם רווח או ירידת שורה).
- כל אדם אחר = הודעה נפרדת. לא ממציאים ולא מוסיפים כלום.
בנוסף, לכל צילום (לפי הסדר, image מ-0): crops = מלבן אחד שמקיף את ההודעה/ות של האדם שכתב לנחמי, כולל תמונה שצירף והכיתוב שלה.
המלבן לא כולל: הפס העליון (שם, תמונת פרופיל, טלפון), המקלדת ושורת ההקלדה למטה, ותשובות של נחמי שמעל או מתחת להודעה.
box = [ymin, xmin, ymax, xmax] בסקלה 0–1000 של הצילום.`;

const SCHEMA: Record<string, unknown> = {                                       // מבנה התשובה שגוגל חייב להחזיר
  recipe: { type: 'OBJECT', properties: {
    title: { type: 'STRING' }, subtitle: { type: 'STRING' },
    ingredients: { type: 'ARRAY', items: { type: 'STRING' } }, steps: { type: 'ARRAY', items: { type: 'STRING' } },
    tip: { type: 'STRING' }, meta: { type: 'STRING' } }, required: ['title', 'ingredients', 'steps'] },
  compliment: { type: 'OBJECT', properties: { messages: { type: 'ARRAY', items: { type: 'STRING' } },
    crops: { type: 'ARRAY', items: { type: 'OBJECT', properties: { image: { type: 'INTEGER' }, box: { type: 'ARRAY', items: { type: 'INTEGER' } } }, required: ['image', 'box'] } } }, required: ['messages'] },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return out({ error: 'POST only' }, 405);
  const key = Deno.env.get('GEMINI_API_KEY') ?? '';                              // המפתח של יודי
  let b: { action?: string; text?: string; images?: { mime: string; data: string }[] };
  try { b = await req.json(); } catch { return out({ error: 'bad json' }, 400); }
  if (!(await isStaff(req))) return out({ error: 'staff only' }, 401);          // לא צוות → לא
  if (b.action === 'ping') return out({ ready: key.length > 20 });
  const kind = b.action === 'recipe' ? 'recipe' : b.action === 'compliment' ? 'compliment' : null;
  if (!kind) return out({ error: 'unknown action' }, 400);
  if (!key) return out({ error: 'no key' }, 503);
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 6);          // עד 6 תמונות
  if (imgs.reduce((n, i) => n + (i?.data?.length ?? 0), 0) > MAX_B64) return out({ error: 'too big' }, 413);
  if (imgs.some((i) => !/^image\/(jpeg|png|webp)$/.test(i?.mime ?? '') || !/^[A-Za-z0-9+/=]+$/.test((i?.data ?? '').slice(0, 200)))) return out({ error: 'bad image' }, 400);
  const text = typeof b.text === 'string' ? b.text.slice(0, 8000) : '';          // הטקסט (עד 8000 תווים)
  if (!text.trim() && !imgs.length) return out({ error: 'empty' }, 400);
  const parts = [{ text: kind === 'recipe' ? RECIPE : COMPLIMENT }, ...(text.trim() ? [{ text: 'המקור:\n' + text }] : []),
    ...imgs.map((i) => ({ inlineData: { mimeType: i.mime, data: i.data } }))];
  const gen = { temperature: 0.1, responseMimeType: 'application/json', responseSchema: SCHEMA[kind] }; // ההגדרות הבסיסיות
  const fast = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { ...gen, thinkingConfig: { thinkingLevel: 'low' } } }); // חשיבה קצרה – תשובה מהירה
  const plain = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: gen }); // למודל שלא מכיר "חשיבה קצרה"
  let last = '';
  for (const m of MODELS) {                                                      // המודל הראשון שעובד
    type G = { error?: { message?: string }; candidates?: { content?: { parts?: { text?: string }[] } }[] }; // צורת התשובה
    const ask = (body: string, ms: number) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(ms) }); // בקשה אחת לגוגל
    let r: Response, j: G;                                                       // תשובת גוגל
    try {
      r = await ask(fast, m === MODELS[0] ? 45000 : 30000);                      // הראשון עד 45 שניות, השאר עד 30 (הכול יחד מתחת ל-150 של השרת)
      j = await r.json().catch(() => ({})) as G;
      if (r.status === 400 && /think/i.test(j.error?.message ?? '')) { r = await ask(plain, 25000); j = await r.json().catch(() => ({})) as G; } // לא מכיר חשיבה קצרה – שוב בלי
    } catch { console.error('gemini', m, 'timeout'); last = 'timeout'; continue; } // לא ענה בזמן – המודל הבא
    if (r.status === 404) { console.error('gemini', m, 404); last = j.error?.message ?? 'not found'; continue; } // אין מודל כזה – הבא (נרשם ביומן)
    if (!r.ok) { console.error('gemini', m, r.status, (j.error?.message ?? '').slice(0, 300)); last = j.error?.message ?? `HTTP ${r.status}`; if (r.status >= 500 || r.status === 429 || r.status === 400) continue; return out({ error: last }, 502); } // נרשם ביומן (בלי המפתח); עומס/מודל לא זמין – מנסים את הבא
    const raw = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    try { return out({ model: m, data: JSON.parse(raw) }); } catch { return out({ error: 'bad answer' }, 502); }
  }
  return out({ error: last || 'no model' }, /quota|RESOURCE|429/i.test(last) ? 429 : 502); // אף מודל לא עבד
});
