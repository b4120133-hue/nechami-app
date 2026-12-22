// studio-inbox: "תיבת הדואר" של הקלוד של יודי – במקום הג'ימייל.
// הסטודיו (באפליקציה) שומר כאן כל בקשה / אישור / בקשת שינוי שנחמי שולחת (אותו נושא ואותו טקסט כמו במייל, כולל ה-JSON שבסוף).
// הקלוד של יודי קורא מכאן עם סוד משותף (STUDIO_INBOX_SECRET), בדיוק כמו שהיה קורא מייל. בתקופת המעבר המייל ממשיך לצאת גם הוא.
// פעולות:
//   put       – הסטודיו שומר הודעה (רק צוות מחובר; הטוקן של המשתמש)
//   list      – הקלוד של יודי: ההודעות מ-120 הימים האחרונים (או מאז since), החדשה ראשונה; תמונת דוגמה = קישור זמני
//   requests  – הקלוד של יודי: בקשות "📨 בקשה חדשה" שעוד פתוחות, עם קישורים זמניים לצירופים (במקום תיקיית הדרייב)
//   upload_start / upload_done – הקלוד של יודי מעלה סרטון/תמונה ישר ל"למיון" (בלי לבחור קבצים בדפדפן): קישור העלאה זמני, ואז רישום
//   backup    – הקלוד של יודי: רשימת כל הקבצים שבאפליקציה עם קישורי הורדה ליום (גיבוי לדרייב בלי חלון כניסה של גוגל)
// פריסה: verify_jwt=false (הקלוד של יודי לא מחובר כמשתמש – הסוד הוא האימות; ב-put בודקים את הטוקן כאן).
import { createClient } from 'npm:@supabase/supabase-js@2';                     // הספרייה של Supabase

const BUCKET = 'inbox';                                                         // דלי פרטי להודעות (נוצר כאן בפעם הראשונה)
const DAY = 864e5;                                                              // יום במילישניות
const cors = {                                                                  // מותר לקרוא מהסטודיו בדפדפן (רק put צריך)
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-inbox-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                     // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const db = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); // מפתח השרת (לא יוצא החוצה)

async function sameSecret(given: string): Promise<boolean> {                     // השוואת סוד בזמן קבוע
  const secret = Deno.env.get('STUDIO_INBOX_SECRET') ?? '';                      // הסוד המשותף עם הקלוד של יודי
  if (secret.length < 24 || !given) return false;                               // אין סוד מוגדר (או קצר מדי) → אף אחד לא נכנס
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); // גיבוב
  const [a, b] = await Promise.all([h(given), h(secret)]);                       // שני גיבובים באותו אורך
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];          // משווים את כל הבתים תמיד
  return diff === 0;
}

let bucketReady = false;                                                         // כבר וידאנו שהדלי קיים?
async function ensureBucket(admin: ReturnType<typeof db>) {                      // יוצר את הדלי הפרטי אם אין
  if (bucketReady) return;
  const { data } = await admin.storage.getBucket(BUCKET);                       // קיים?
  if (!data) {
    const { error } = await admin.storage.createBucket(BUCKET, {                 // לא – יוצרים
      public: false, fileSizeLimit: 5 * 1048576,                                 // פרטי; עד 5MB לקובץ
      allowedMimeTypes: ['application/json', 'image/jpeg'],                      // רק הודעות ותמונות דוגמה
    });
    if (error && !/exist/i.test(error.message)) throw error;                    // "כבר קיים" (מירוץ) – בסדר
  }
  bucketReady = true;
}

function stamp(d = new Date()): string {                                         // מזהה שממוין לפי זמן: 20261209T101500Z
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

async function put(req: Request, b: Record<string, unknown>) {                    // הסטודיו שומר הודעה
  const admin = db();
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');  // מי שולח
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who?.user) return out({ error: 'login' }, 401);                           // לא מחובר
  const { data: me } = await admin.from('staff').select('role,display_name').eq('user_id', who.user.id).maybeSingle();
  if (!me || !['admin', 'editor'].includes(me.role)) return out({ error: 'staff only' }, 403); // רק צוות

  const subject = String(b.subject ?? '').slice(0, 300).trim();                 // הנושא
  let body = String(b.body ?? '');                                               // הטקסט (כמו במייל)
  if (!subject || !body) return out({ error: 'empty' }, 400);
  if (body.length > 4 * 1048576) return out({ error: 'too big' }, 413);          // 🛡️ תקרה

  let sample: Uint8Array | null = null;                                          // תמונת דוגמה (אם הייתה בתוך הטקסט)
  const m = body.match(/NECHAMIT-SAMPLE:([A-Za-z0-9+/=\s]+?):END/);             // הקוד שהסטודיו שם בגוף המייל
  if (m) {
    try { sample = Uint8Array.from(atob(m[1].replace(/\s+/g, '')), (c) => c.charCodeAt(0)); } catch { sample = null; } // מפענחים
    if (sample && sample.length > 4 * 1048576) sample = null;                    // גדולה מדי – מוותרים עליה
    body = body.replace(m[0], sample ? 'NECHAMIT-SAMPLE:(בקובץ – sample_url)' : '').trimEnd(); // הטקסט נשאר קצר
  }
  if (body.length > 200_000) return out({ error: 'too big' }, 413);             // בלי הדוגמה – טקסט רגיל בלבד

  await ensureBucket(admin);
  const id = `${stamp()}-${crypto.randomUUID().slice(0, 6)}`;                    // מזהה ההודעה
  if (sample) {
    const { error } = await admin.storage.from(BUCKET).upload(`m/${id}.jpg`, sample, { contentType: 'image/jpeg' });
    if (error) sample = null;                                                    // לא נשמרה – ממשיכים בלי
  }
  const msg = { id, at: new Date().toISOString(), subject, body, sample: !!sample, by: me.display_name ?? null }; // ההודעה
  const { error } = await admin.storage.from(BUCKET).upload(`m/${id}.json`,
    new TextEncoder().encode(JSON.stringify(msg)), { contentType: 'application/json' });
  if (error) return out({ error: 'save failed' }, 500);
  return out({ ok: true, id });
}

async function list(b: Record<string, unknown>) {                                 // הקלוד של יודי קורא הודעות
  const admin = db();
  await ensureBucket(admin);
  const sinceRaw = String(b.since ?? '');                                        // "מאז" (מזהה או זמן ISO) – לא חובה
  const since = /^\d{8}T\d{6}Z/.test(sinceRaw) ? sinceRaw : stamp(new Date(Date.now() - (Number(b.days) > 0 ? Math.min(Number(b.days), 365) : 120) * DAY)); // ברירת מחדל: 120 יום
  const { data: files, error } = await admin.storage.from(BUCKET).list('m', { limit: 1000, sortBy: { column: 'name', order: 'desc' } });
  if (error) return out({ error: 'list failed' }, 500);
  const names = (files ?? []).map((f) => f.name).filter((n) => n.endsWith('.json') && n > since).slice(0, 200); // החדשות, עד 200
  const msgs = await Promise.all(names.map(async (n) => {
    const { data } = await admin.storage.from(BUCKET).download(`m/${n}`);       // ההודעה עצמה
    if (!data) return null;
    const msg = JSON.parse(await data.text());
    if (msg.sample) {                                                            // תמונת דוגמה → קישור זמני ליום
      const { data: s } = await admin.storage.from(BUCKET).createSignedUrl(`m/${msg.id}.jpg`, DAY / 1000);
      msg.sample_url = s?.signedUrl ?? null;
    }
    return msg;
  }));
  return out({ messages: msgs.filter(Boolean) });                               // החדשה ראשונה
}

async function requests() {                                                       // בקשות "📨" פתוחות, עם צירופים
  const admin = db();
  const { data, error } = await admin.from('studio_requests').select('id,body,link,files,status,answer,created_at')
    .neq('status', 'done').order('created_at', { ascending: true }).limit(100);
  if (error) return out({ error: 'read failed' }, 500);
  const rows = await Promise.all((data ?? []).map(async (r) => {
    const files = await Promise.all(((r.files ?? []) as { name: string; path: string; mime?: string; size?: number }[]).map(async (f) => {
      const { data: s } = await admin.storage.from('media').createSignedUrl(f.path, DAY / 1000); // קישור זמני ליום
      return { name: f.name, mime: f.mime ?? null, size: f.size ?? null, url: s?.signedUrl ?? null };
    }));
    return { ...r, files };
  }));
  return out({ requests: rows });
}

const YUDI = 'c5ed4119-ca94-4c46-b0d1-592da842bbe0';                            // המשתמש של יודי – הקבצים נרשמים על שמו
const MAX_MEDIA = 50 * 1048576;                                                  // תקרת הדלי media (50MB)
const KINDS = /^(video|image)\/[a-z0-9.+-]{1,40}$/;                              // רק סרטון או תמונה
const PATH = new RegExp(`^${YUDI}/[0-9a-f-]{36}\\.[a-z0-9]{1,5}$`);              // נתיב שאנחנו נתנו (לא כל נתיב)
const THUMB = /^[0-9a-f-]{36}\.jpg$/;                                            // נתיב תמונה ממוזערת שנתנו

async function uploadStart(b: Record<string, unknown>) {                          // שלב 1: קישור העלאה זמני
  const admin = db();
  const mime = String(b.mime ?? '').toLowerCase(), size = Number(b.size);        // סוג וגודל הקובץ
  if (!KINDS.test(mime)) return out({ error: 'only video/* or image/*' }, 400);   // 🛡️ רק מדיה
  if (!(size > 0 && size <= MAX_MEDIA)) return out({ error: 'size must be 1..52428800 bytes' }, 413); // 🛡️ תקרה
  const { data: dup } = await admin.from('items').select('id,title,status').eq('size_bytes', size).neq('status', 'archived').limit(1); // אותו קובץ כבר באפליקציה?
  if (dup?.length) return out({ duplicate: true, item: dup[0] });                // כבר קיים – לא מעלים שוב
  const ext = (String(b.name ?? '').match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? mime.split('/')[1]).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin'; // סיומת
  const path = `${YUDI}/${crypto.randomUUID()}.${ext}`;                          // שם אקראי בתיקייה של יודי
  const thumb = `${crypto.randomUUID()}.jpg`;                                    // מקום לתמונה ממוזערת (רשות)
  const { data: m, error: e1 } = await admin.storage.from('media').createSignedUploadUrl(path); // קישור העלאה לקובץ
  const { data: t, error: e2 } = await admin.storage.from('thumbs').createSignedUploadUrl(thumb); // קישור העלאה לתמונה
  if (e1 || !m || e2 || !t) return out({ error: 'could not open upload' }, 500);
  return out({ path, upload_url: m.signedUrl, thumb_path: thumb, thumb_upload_url: t.signedUrl }); // מעלים ב-PUT לכל קישור
}

async function exists(admin: ReturnType<typeof db>, bucket: string, path: string): Promise<number | null> { // הקובץ באמת עלה? מחזיר את הגודל
  const i = path.lastIndexOf('/'), dir = i < 0 ? '' : path.slice(0, i), name = path.slice(i + 1); // תיקייה ושם
  const { data } = await admin.storage.from(bucket).list(dir, { search: name, limit: 5 }); // מחפשים בדיוק אותו שם
  const f = (data ?? []).find((x) => x.name === name);
  return f ? Number((f.metadata as { size?: number } | null)?.size ?? 0) : null;
}

async function uploadDone(b: Record<string, unknown>) {                           // שלב 2: רישום ב"למיון"
  const admin = db();
  const path = String(b.path ?? ''), mime = String(b.mime ?? '').toLowerCase(); // מה עלה
  const title = String(b.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120); // השם הנקי בעברית
  const thumb = b.thumb_path ? String(b.thumb_path) : null;                      // תמונה ממוזערת (אם עלתה)
  const dur = Number(b.duration_s);                                              // אורך בשניות (רשות)
  if (!PATH.test(path) || !KINDS.test(mime)) return out({ error: 'bad path or mime' }, 400); // 🛡️ רק נתיב שנתנו
  if (!title) return out({ error: 'title required (clean Hebrew)' }, 400);
  if (thumb && !THUMB.test(thumb)) return out({ error: 'bad thumb_path' }, 400);
  const size = await exists(admin, 'media', path);                               // באמת עלה?
  if (!size) return out({ error: 'file not uploaded' }, 409);
  const thumbOk = thumb ? (await exists(admin, 'thumbs', thumb)) !== null : false; // התמונה עלתה?
  const { data, error } = await admin.from('items').insert({                     // פריט חדש: טיוטה בלי פינה = "למיון"
    title, kind: mime.startsWith('image/') ? 'image' : 'video', corner_id: null, status: 'draft', source: 'sort',
    storage_path: path, thumb_path: thumbOk ? thumb : null, mime, size_bytes: size,
    duration_s: dur > 0 && dur < 36000 ? Math.round(dur) : null, created_by: YUDI, published_to: [],
  }).select('id').single();
  if (error) {
    await admin.storage.from('media').remove([path]);                            // לא נרשם → לא משאירים קובץ יתום
    if (thumbOk) await admin.storage.from('thumbs').remove([thumb!]);
    return out({ error: error.code === '23505' ? 'title already waiting in sort – change the title' : error.code === 'P0003' ? 'duplicate file' : 'save failed' }, 409);
  }
  return out({ ok: true, id: data.id });                                         // עלה ומחכה לנחמי ב"למיון"
}

async function backup(b: Record<string, unknown>) {                               // רשימת גיבוי עם קישורי הורדה ליום
  const admin = db();
  const since = /^\d{4}-\d{2}-\d{2}/.test(String(b.since ?? '')) ? String(b.since) : '2000-01-01'; // רק מה שהשתנה מאז (רשות)
  const { data, error } = await admin.from('items')
    .select('id,title,kind,status,mime,size_bytes,storage_path,created_at,updated_at,corners(title)')
    .neq('status', 'archived').not('storage_path', 'is', null).gte('updated_at', since)
    .order('created_at', { ascending: true }).limit(2000);
  if (error) return out({ error: 'read failed' }, 500);
  const files = await Promise.all((data ?? []).map(async (r) => {
    const { data: s } = await admin.storage.from('media').createSignedUrl(r.storage_path as string, DAY / 1000); // קישור ליום
    const corner = (r.corners as { title?: string } | null)?.title ?? 'למיון';
    return { id: r.id, title: r.title, corner, status: r.status, mime: r.mime, size: r.size_bytes,
      ext: String(r.storage_path).split('.').pop(), created_at: r.created_at, updated_at: r.updated_at, url: s?.signedUrl ?? null };
  }));
  return out({ files });                                                         // שומרים לפי פינה/שם; מדלגים על מה שכבר יש באותו גודל
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });    // בדיקה מקדימה של הדפדפן
  if (req.method !== 'POST') return out({ error: 'POST only' }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return out({ error: 'bad json' }, 400); }
  try {
    if (b.action === 'put') return await put(req, b);                            // מהסטודיו (צוות)
    if (!(await sameSecret(req.headers.get('x-inbox-secret') ?? ''))) return out({ error: 'secret' }, 401); // השאר – רק עם הסוד
    if (b.action === 'list') return await list(b);
    if (b.action === 'requests') return await requests();
    if (b.action === 'upload_start') return await uploadStart(b);              // העלאה ישירה ל"למיון"
    if (b.action === 'upload_done') return await uploadDone(b);
    if (b.action === 'backup') return await backup(b);                           // גיבוי
    if (b.action === 'ping') return out({ ok: true });                           // בדיקת חיבור לקלוד של יודי
    return out({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error('studio-inbox', (e as Error).message);                         // ללוג בלבד (בלי תוכן ההודעה)
    return out({ error: 'server' }, 500);
  }
});
