// pool-sync: הצינור של יודי (סרטוני נחמית, תהילים, תשובות) מעלה את תיקיית pool/ ישר לאחסון של האפליקציה – במקום ל-GitHub הציבורי.
// המבנה זהה ל-pool/ של יודי (pool/<סדרה>/index.json, <תאריך>.mp4, requests.json, answers.json...), לכן הסטודיו לא משתנה – רק הכתובת שממנה הוא קורא.
// מי קורא לכאן: רק הסקריפט pool/tools/app_sync.py במחשב של יודי, עם סוד משותף בכותרת x-pool-secret. אין גישה מהדפדפן.
// הקבצים עצמם לא עוברים כאן: הפונקציה נותנת "כתובת העלאה" חד-פעמית, והסקריפט שולח את הקובץ ישר לאחסון.
// פעולות: ping (בדיקת חיבור) · list (מה כבר יש, עם גדלים) · sign (כתובות העלאה) · remove (מחיקת קבצים שנגמר זמנם).
// סוד (Supabase → Edge Functions → Secrets): POOL_SYNC_SECRET. פריסה בלי בדיקת כניסה (verify_jwt=false) – הסוד הוא האימות.
import { createClient } from 'npm:@supabase/supabase-js@2';                     // הספרייה של Supabase

const BUCKET = 'pool';                                                           // הדלי הציבורי (אותו תוכן שהיה ציבורי ב-GitHub)
const SECRET = Deno.env.get('POOL_SYNC_SECRET') ?? '';                           // הסוד המשותף עם הסקריפט של יודי
const SEG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}$/;                                // חלק אחד בנתיב: אותיות, ספרות, _ . - (בלי .. ובלי עברית)
const EXT: Record<string, string> = {                                            // סוגי הקבצים המותרים → סוג התוכן
  mp4: 'video/mp4', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  json: 'application/json', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav',
};
const MAX_BATCH = 100;                                                           // עד 100 קבצים בבקשה אחת

const out = (body: unknown, status = 200) =>                                     // תשובה בפורמט קבוע (בלי CORS – לא לדפדפן)
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function sameSecret(given: string): Promise<boolean> {                     // השוואת סוד בזמן קבוע
  if (SECRET.length < 32 || !given) return false;                                // אין סוד (או קצר מדי) → אף אחד לא נכנס
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); // גיבוב
  const [a, b] = await Promise.all([h(given), h(SECRET)]);                       // שני גיבובים באותו אורך
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];          // משווים את כל הבתים תמיד
  return diff === 0;
}

function typeOf(path: unknown): string | null {                                  // נתיב תקין → סוג התוכן; לא תקין → null
  if (typeof path !== 'string' || path.length > 200) return null;                // לא טקסט / ארוך מדי
  const parts = path.split('/');                                                 // החלקים
  if (parts.length > 4 || !parts.every((p) => SEG.test(p) && !p.includes('..'))) return null; // עד 4 רמות, כל חלק תקין
  return EXT[(path.split('.').pop() ?? '').toLowerCase()] ?? null;               // רק סיומות מוכרות
}

let ready: Promise<void> | null = null;                                          // הדלי נבדק פעם אחת בכל הפעלה
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); // מפתח השרת (לא יוצא החוצה)
function ensureBucket() {                                                        // יוצר את הדלי אם עוד אין (אותן הגדרות כמו 0014)
  return ready ??= (async () => {
    const { data } = await db.storage.getBucket(BUCKET);                         // קיים?
    if (data) return;                                                            // כן – סיימנו
    const { error } = await db.storage.createBucket(BUCKET, {                    // לא – יוצרים
      public: true, fileSizeLimit: 52428800,                                     // ציבורי לקריאה בלבד; עד 50MB לקובץ (התקרה של התוכנית החינמית)
      allowedMimeTypes: [...new Set(Object.values(EXT))],                        // רק הסוגים המותרים
    });
    if (error && !/exist/i.test(error.message)) { ready = null; throw error; }   // נכשל – ננסה שוב בפעם הבאה
  })();
}

async function listAll(prefix = '', depth = 0, acc: { path: string; size: number }[] = []) { // כל הקבצים בדלי, עם גודל
  for (let offset = 0; ; offset += 1000) {                                       // בעמודים של 1000
    const { data, error } = await db.storage.from(BUCKET).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const o of data ?? []) {
      const p = prefix ? `${prefix}/${o.name}` : o.name;                         // הנתיב המלא
      if (o.id === null) { if (depth < 3) await listAll(p, depth + 1, acc); }    // תיקייה → נכנסים (עד 4 רמות)
      else acc.push({ path: p, size: (o.metadata as { size?: number } | null)?.size ?? 0 }); // קובץ
    }
    if ((data ?? []).length < 1000) return acc;                                  // העמוד האחרון
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return out({ error: 'POST only' }, 405);            // רק POST
  if (!(await sameSecret(req.headers.get('x-pool-secret') ?? ''))) return out({ error: 'unauthorized' }, 401); // בלי הסוד – לא ממשיכים
  const b = await req.json().catch(() => ({})) as { action?: string; paths?: unknown[] }; // גוף הבקשה
  try {
    await ensureBucket();                                                        // הדלי קיים
    if (b.action === 'ping') return out({ ok: true });                           // בדיקת חיבור – בלי שינוי
    if (b.action === 'list') return out({ files: await listAll() });             // מה כבר יש (הסקריפט משווה לפי גודל)
    const paths = Array.isArray(b.paths) ? b.paths : [];                         // הקבצים לפעולה
    if (!paths.length || paths.length > MAX_BATCH) return out({ error: `paths: 1-${MAX_BATCH}` }, 400); // כמות סבירה
    const bad = paths.filter((p) => !typeOf(p));                                 // נתיבים לא תקינים
    if (bad.length) return out({ error: 'bad path', bad: bad.slice(0, 5) }, 400); // לא נוגעים בכלום אם יש אחד רע
    if (b.action === 'sign') {                                                   // כתובות העלאה (מחליפות קובץ קיים)
      const urls: Record<string, string> = {};
      for (const p of paths as string[]) {
        const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(p, { upsert: true }); // תקפה שעתיים
        if (error) return out({ error: 'sign failed', path: p, detail: error.message }, 502);
        urls[p] = data.signedUrl;                                                // הסקריפט שולח PUT לכתובת הזו
      }
      return out({ urls, types: Object.fromEntries((paths as string[]).map((p) => [p, typeOf(p)])) }); // + סוג התוכן לכל קובץ
    }
    if (b.action === 'remove') {                                                 // סרטונים ישנים (הצינור מוחק אחרי 3 ימים)
      const { data, error } = await db.storage.from(BUCKET).remove(paths as string[]);
      return error ? out({ error: 'remove failed', detail: error.message }, 502) : out({ removed: (data ?? []).length });
    }
    return out({ error: 'unknown action' }, 400);                                // פעולה לא מוכרת
  } catch (e) { return out({ error: 'server', detail: (e as Error).message }, 500); } // תקלה – בלי לחשוף סודות
});
