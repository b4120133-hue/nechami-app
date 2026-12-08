// pool-sync: הצינור של יודי (סרטוני נחמית, תהילים, תשובות) מעלה את תיקיית pool/ ישר לאחסון של האפליקציה – במקום ל-GitHub הציבורי.
// המבנה זהה ל-pool/ של יודי (pool/<סדרה>/index.json, <תאריך>.mp4, requests.json, answers.json...), לכן הסטודיו לא משתנה – רק הכתובת שממנה הוא קורא.
// מי קורא לכאן: (1) התזמון במסד כל 10 דקות – פעולת pull, בלי סוד: השרת מעתיק בעצמו מה-GitHub הציבורי של יודי (0016).
// (2) הסקריפט pool/tools/app_sync.py, עם סוד משותף בכותרת x-pool-secret (גיבוי – לא נחוץ כשה-pull עובד). אין גישה מהדפדפן.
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

// ---------- pull: מעתיקים בעצמנו מה-GitHub הציבורי של יודי (בלי סוד – רק קוראים משם, ולא יותר מפעם ב-3 דקות) ----------
const REPO = 'b4120133-hue/nechami-studio';                                     // המאגר של יודי (ציבורי)
const GH = { 'User-Agent': 'nechami-app-pool-pull', Accept: 'application/vnd.github+json' }; // GitHub דורש שם מזהה
const MAX_FILE = 52428800;                                                       // 50MB – התקרה של הדלי
type Want = { size: number; sha: string };

async function pull() {
  const t0 = Date.now();
  const since = new Date(t0 - 3 * 60_000).toISOString();                         // 🛡️ לא יותר מפעם ב-3 דקות (גם אם מישהו קורא שוב ושוב)
  const { data: st, error: se } = await db.from('pool_pull_state').update({ last_run: new Date(t0).toISOString() })
    .eq('id', 1).or(`last_run.is.null,last_run.lt."${since}"`).select('etag,shas').maybeSingle();
  if (se) throw new Error('state: ' + se.message);
  if (!st) return { skipped: 'too-soon' };

  const c = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: { ...GH, ...(st.etag ? { 'If-None-Match': st.etag } : {}) } }); // מה הגרסה האחרונה?
  if (c.status === 304) { await c.body?.cancel(); return { unchanged: true }; } // אין שינוי (לא נספר במכסה של GitHub)
  if (!c.ok) { await c.body?.cancel(); return save(st.shas, null, { error: `github commits ${c.status}` }); }
  const commit = await c.json() as { sha: string; commit: { tree: { sha: string } } };
  const t = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${commit.commit.tree.sha}?recursive=1`, { headers: GH }); // כל הקבצים בגרסה הזו
  if (!t.ok) { await t.body?.cancel(); return save(st.shas, null, { error: `github tree ${t.status}` }); }
  const tree = await t.json() as { truncated: boolean; tree: { path: string; type: string; size?: number; sha: string }[] };
  if (tree.truncated) return save(st.shas, null, { error: 'tree truncated' });  // רשימה חלקית – לא מוחקים כלום על סמך חצי רשימה

  const want = new Map<string, Want>();                                          // מה צריך להיות אצלנו (כמו app_sync.py)
  for (const x of tree.tree) {
    if (x.type !== 'blob' || !x.path.startsWith('pool/')) continue;
    const p = x.path.slice(5);                                                   // בלי "pool/"
    if (/^(tools|src)\//.test(p) || p === 'lock.json' || !typeOf(p) || (x.size ?? 0) > MAX_FILE) continue; // כלים / קוד / עברית / גדול מדי – לא
    want.set(p, { size: x.size ?? 0, sha: x.sha });
  }
  if (!want.size) return save(st.shas, null, { error: 'empty pool – nothing changed' }); // 🛡️ תיקייה ריקה = כנראה תקלה, לא מוחקים הכול

  const have = new Map((await listAll()).map((f) => [f.path, f.size]));          // מה כבר אצלנו
  const shas: Record<string, string> = { ...(st.shas as Record<string, string>) };
  for (const [p, w] of want) if (!shas[p] && !p.endsWith('.json') && have.get(p) === w.size) shas[p] = w.sha; // פעם ראשונה: קובץ באותו גודל = כבר הועלה (לא מעתיקים שוב 300MB)
  const todo = [...want].filter(([p, w]) => shas[p] !== w.sha)                    // חדש או השתנה
    .sort(([a], [b]) => Number(a.endsWith('.json')) - Number(b.endsWith('.json'))); // קודם סרטונים ותמונות, בסוף הרשימות (שלא יפנו לקובץ שעוד לא הגיע)

  let copied = 0, bytes = 0, failed = 0;
  for (const [p, w] of todo) {
    if (Date.now() - t0 > 100_000 || bytes > 200 * 1048576) break;              // ⏱️ מגבלת זמן / נפח – השאר בפעם הבאה
    try {
      const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${commit.sha}/pool/${p}`); // בדיוק הגרסה הזו (לא עותק ישן מהמטמון)
      if (!r.ok) { await r.body?.cancel(); failed++; continue; }
      const buf = new Uint8Array(await r.arrayBuffer());
      const { error } = await db.storage.from(BUCKET).upload(p, buf, { upsert: true, contentType: typeOf(p)!, cacheControl: p.endsWith('.json') ? '60' : '86400' });
      if (error) { failed++; continue; }
      shas[p] = w.sha; copied++; bytes += buf.length;
    } catch { failed++; }
  }
  const done = copied === todo.length;                                           // הכול הועתק?
  const gone = [...have.keys()].filter((p) => !want.has(p)).slice(0, 80);        // יודי מחק (סרטון ישן) → מוחקים גם אצלנו (עד 80 בפעם)
  if (gone.length) { const { error } = await db.storage.from(BUCKET).remove(gone); if (!error) for (const p of gone) delete shas[p]; }
  return save(shas, done ? c.headers.get('etag') : null, { commit: commit.sha.slice(0, 7), todo: todo.length, copied, failed, mb: Math.round(bytes / 1048576), removed: gone.length, s: Math.round((Date.now() - t0) / 1000) }); // לא סיים → בפעם הבאה בודקים שוב
}

async function save(shas: unknown, etag: string | null, result: Record<string, unknown>) { // שומרים מצב + תוצאה
  await db.from('pool_pull_state').update({ shas, etag, last_result: { ...result, at: new Date().toISOString() } }).eq('id', 1);
  return result;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return out({ error: 'POST only' }, 405);            // רק POST
  const head = req.headers.get('x-pool-secret');
  if (!head) {                                                                   // בלי סוד – רק "pull" (מהתזמון במסד)
    const pb = await req.json().catch(() => ({})) as { action?: string };
    if (pb.action !== 'pull') return out({ error: 'unauthorized' }, 401);
    try { await ensureBucket(); return out(await pull()); }
    catch (e) { console.error('pull', e); return out({ error: 'server', detail: (e as Error).message.slice(0, 200) }, 500); }
  }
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
