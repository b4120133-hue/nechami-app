// שלב ב: הסטודיו של יודי עובד בלי גוגל (בלי דרייב, בלי גיליונות, בלי טפסים ובלי כניסה עם חשבון גוגל).
// הקוד של יודי לא משתנה. הקובץ הזה רץ אחרי הקוד שלו (סקריפט מודול נטען אחרון) ומחליף כמה פונקציות שלו בגרסה שעובדת מול Supabase:
//  • gToken / dApi – "כרטיס" ו"דרייב" מדומים. dApi מכיר רק את הבקשות המעטות שהקוד של יודי עדיין שולח (מאגר הסטטוס, שירים) – כל השאר נעצר בהודעה ברורה.
//  • משימות יומיות, מאגר הסטטוס, "כבר הועלה", בקשות ליודי, מוזיקה → טבלאות studio_* (0011_studio_data.sql).
//  • "לפרסם בקהילה" / "לשמור בספרייה" → קובץ בדלי media + פריט בספרייה של האפליקציה (פרסום – רק אחרי אישור של נחמי, לעולם לא אוטומטי).
// כל החלפה כאן נוגעת בשם של פונקציה של יודי. אם יודי משנה שם – הבדיקות (tests/e2e/studio-data.spec.ts) נכשלות, ומעדכנים כאן.
import { fetchMedia, makeThumb, MAX_BYTES, mediaUrl, removeMedia, uploadMedia, uploadThumb } from './media'; // הקבצים בדלי
import {  // מהטבלאות במסד:
  addItem, addQueue, addRequest, deleteQueue, listCorners, listMusic, listQueue, loadPosted, loadTasks, oldDone,  // פריטים, מאגר, בקשות, פינות, שירים, משימות
  patchQueue, pendingCount, prunePosted, requestAnswers, saveTasks, setPosted,  // עדכונים, מונים וניקוי
  type Corner, type QueueRow, type ReqFile, type TaskRow,  // תיאורי הנתונים
} from './data';                                                           // הטבלאות במסד

type Fn = (...a: never[]) => unknown;                                      // פונקציה כלשהי של יודי
type Obj = Record<string, unknown>;                                        // אובייקט כלשהו
type Src = { key: string; name: string; url?: string; blob?: Blob; hint?: string }; // "מה לשמור" כמו שיודי מעביר
type DriveFile = { id: string; name: string; mimeType: string; size: string; appProperties: Record<string, string> }; // קובץ "כמו בדרייב"

const W = window as unknown as Obj;                                        // הפונקציות של יודי יושבות על window
const $ = (id: string) => document.getElementById(id);                     // כמו $ של יודי
const NO_DRIVE = 'זה עבד דרך גוגל דרייב, והסטודיו כבר לא מחובר לגוגל. עושים את זה מהאפליקציה (ספרייה / להעלות)'; // בקשה לדרייב שלא הועברה
const FROM_DRIVE = 'הקובץ הזה עדיין בדרייב. מורידים אותו לטלפון ומוסיפים מכאן („➕ להוסיף סרטון מהטלפון”)'; // קובץ ישן מהדרייב
const STATUS_FOLDER = 'sq_folder';                                         // "התיקייה" המדומה של מאגר הסטטוס
const isQ = (id: string) => id.startsWith('sq_');                          // סרטון במאגר הסטטוס (שורה במסד)
const rowId = (id: string) => id.slice(3);                                 // המזהה במסד (בלי "sq_")
const queuePaths = new Map<string, string>();                              // סרטון במאגר → הנתיב שלו בדלי
const musicPaths = new Map<string, string>();                              // שיר → הנתיב שלו בדלי
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }); // תשובה "כמו מהדרייב"

function yudi<T>(name: string): T {                                        // קורא משתנה של יודי שהוגדר ב-const/let (לא יושב על window)
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) throw new Error('bad name');       // רק שם פשוט – לא קוד
  return new Function(`return typeof ${name}==="undefined"?undefined:${name}`)() as T; // רץ בהיקף הגלובלי ורואה את המשתנים שלו
}
function setYudi(name: string, v: unknown) {                               // משנה משתנה let של יודי (למשל רשימת הצירופים)
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) throw new Error('bad name');       // רק שם פשוט
  new Function('v', `${name}=v`)(v);                                       // השמה בהיקף הגלובלי
}
const call = <T = unknown>(name: string, ...a: unknown[]) => yudi<(...x: unknown[]) => T>(name)(...a); // קריאה לפונקציה של יודי לפי שם (גם const)
const staff = () => (W.__studioStaff as { uid: string; role: string } | null); // מי מחובר (מהגשר)
const msg = (e: unknown) => (e as Error)?.message || 'שגיאה';               // טקסט השגיאה

// ---------- 1. "דרייב" מדומה: רק הבקשות שהקוד של יודי עדיין שולח, מול Supabase ----------
async function parseMultipart(body: unknown, contentType: string) {        // פירוק העלאה בסגנון דרייב: פרטים (JSON) + הקובץ
  const bd = /boundary=([^;]+)/.exec(contentType)?.[1];                    // המפריד
  const blob = body instanceof Blob ? body : new Blob([String(body ?? '')]); // הגוף כ-Blob
  if (!bd) throw new Error(NO_DRIVE);                                      // לא העלאה מוכרת
  const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 65536)).arrayBuffer()); // רק ההתחלה (הכותרות קטנות)
  const enc = new TextEncoder(), dec = new TextDecoder();                  // טקסט ↔ בתים
  const find = (n: Uint8Array, from: number) => {                         // חיפוש רצף בתים
    outer: for (let i = from; i <= head.length - n.length; i++) { for (let j = 0; j < n.length; j++) if (head[i + j] !== n[j]) continue outer; return i; }  // משווים בית-בית
    return -1;                                                             // לא נמצא
  };
  const gap = enc.encode('\r\n\r\n'), sep = enc.encode(`\r\n--${bd}\r\n`); // סוף כותרות / מעבר לחלק הבא
  const h1 = find(gap, 0), s = find(sep, h1 + 4), h2 = find(gap, s + sep.length); // איפה כל חלק
  if (h1 < 0 || s < 0 || h2 < 0) throw new Error(NO_DRIVE);                // מבנה לא מוכר
  const meta = JSON.parse(dec.decode(head.slice(h1 + 4, s))) as Obj;       // הפרטים (שם, תיקייה, זמן…)
  const type = /Content-Type:\s*([^\r\n;]+)/i.exec(dec.decode(head.slice(s + sep.length, h2)))?.[1].trim() || 'video/mp4'; // סוג הקובץ
  const end = blob.size - enc.encode(`\r\n--${bd}--`).length;              // סוף הקובץ (לפני המפריד האחרון)
  return { meta, file: blob.slice(h2 + 4, end, type), type };              // הפרטים + הקובץ עצמו
}

async function queuePath(id: string): Promise<string> {                    // הנתיב בדלי של סרטון במאגר
  const p = queuePaths.get(id);                                            // כבר ידוע מהרשימה
  if (p) return p;  // כבר ידוע
  const rows = await listQueue();                                          // אחרת – טוענים שוב
  rows.forEach((r) => queuePaths.set('sq_' + r.id, r.storage_path));       // וזוכרים
  const q = queuePaths.get(id); if (!q) throw new Error('הסרטון כבר לא במאגר'); // נמחק בינתיים
  return q;  // הנתיב
}

async function addToQueue(meta: Obj, file: Blob, type: string): Promise<string> { // סרטון (או חלק) חדש במאגר הסטטוס
  const ap = (meta.appProperties ?? {}) as Record<string, string>;         // זמן, חזרה, קבוצה, חלק, כותרת
  const name = String(meta.name ?? 'סרטון.mp4');                           // שם הקובץ
  const path = await uploadMedia(new File([file], name, { type }));        // לדלי
  try {
    const id = await addQueue({ grp: ap.grp || 'g' + Date.now().toString(36), part: +ap.part || 1, parts: +ap.parts || 1, // לקבוצה
      title: ap.title || name.replace(/\.[^.]+$/, ''), post_at: ap.at, rep: ap.rep || 'once', name, storage_path: path, mime: type, size_bytes: file.size }); // לטבלה
    queuePaths.set('sq_' + id, path);                                      // זוכרים איפה הקובץ
    return 'sq_' + id;                                                     // מזהה "כמו בדרייב"
  } catch (e) { removeMedia(path).catch(() => {}); throw e; }              // הטבלה נכשלה → לא משאירים קובץ יתום
}

export async function drive(path: string, opt: RequestInit = {}): Promise<Response> { // מחליף את dApi של יודי
  const method = (opt.method ?? 'GET').toUpperCase();                      // סוג הבקשה
  const h = (opt.headers ?? {}) as Record<string, string>;                 // הכותרות
  const one = /\/files\/([\w-]+)(\/copy)?(?:\?(.*))?$/.exec(path);         // בקשה על קובץ אחד
  if (method === 'GET' && /^\/files\?/.test(path)) {                       // חיפוש בתיקייה
    const q = new URLSearchParams(path.split('?')[1]).get('q') ?? '';      // מה מחפשים
    if (q.includes("name='📱 להעלאה לסטטוס'")) return json({ files: [{ id: STATUS_FOLDER }] }); // "התיקייה" של מאגר הסטטוס
    throw new Error(NO_DRIVE);                                             // כל חיפוש אחר – לא עובר לדרייב
  }
  if (method === 'POST' && /upload\/drive\/v3\/files\?uploadType=multipart/.test(path)) { // העלאה
    const { meta, file, type } = await parseMultipart(opt.body, h['Content-Type'] ?? h['content-type'] ?? ''); // מפרקים
    if (!(meta.parents as string[] | undefined)?.includes(STATUS_FOLDER)) throw new Error(NO_DRIVE); // רק למאגר הסטטוס
    return json({ id: await addToQueue(meta, file, type) });               // שומרים ומחזירים מזהה
  }
  if (one && one[2]) throw new Error(FROM_DRIVE);                          // "העתקה" של קובץ מהדרייב – אין לנו אותו
  if (one && method === 'GET' && /(^|&)alt=media/.test(one[3] ?? '')) {    // הורדת הקובץ עצמו
    const id = one[1];  // המזהה
    if (isQ(id)) return fetchMedia(await queuePath(id));                   // סרטון מהמאגר
    const m = musicPaths.get(id); if (m) return fetchMedia(m);             // שיר
    throw new Error(FROM_DRIVE);                                           // קובץ דרייב ישן
  }
  if (one && method === 'PATCH' && isQ(one[1])) {                          // שינוי סרטון במאגר (זמן חדש / הוצאה / ביטול)
    const b = JSON.parse(String(opt.body ?? '{}')) as { appProperties?: Record<string, string>; trashed?: boolean }; // מה משתנה
    const patch: Partial<QueueRow> = {};                                   // השינוי במסד
    if (b.appProperties?.at) patch.post_at = b.appProperties.at;                // זמן
    if (b.appProperties?.rep) patch.rep = b.appProperties.rep;             // כמה פעמים
    if (b.trashed === true) patch.done_at = new Date().toISOString();      // יצא מהמאגר (נשאר לביטול)
    if (b.trashed === false) patch.done_at = null;                         // "↩️ לבטל" – חוזר
    await patchQueue(rowId(one[1]), patch);                                // שומרים
    return json({ id: one[1] });                                           // כמו דרייב
  }
  throw new Error(NO_DRIVE);                                               // כל בקשה אחרת לדרייב – נעצרת עם הסבר
}

// ---------- 2. מאגר הסטטוס ----------
let cleaned = false;                                                       // ניקוי קבצים ישנים – פעם אחת בכל פתיחה
function cleanupDone() {                                                   // קבצים של סרטונים שעלו לפני יותר מ-3 ימים – נמחקים מהדלי (שלא יתמלא)
  if (cleaned) return; cleaned = true;                                     // רק פעם אחת
  oldDone(3).then(async (rows) => {                                        // מה שעלה מזמן
    for (const r of rows) if (await removeMedia(r.storage_path)) await deleteQueue(r.id); // הקובץ נמחק → גם השורה (המסד מתיר רק לנחמי או לבעלים)
  }).catch(() => {});                                                      // לא קריטי
}

async function stList(): Promise<DriveFile[]> {                            // מחליף את NMSTATUS.list: התור מהמסד, בצורה שהקוד של יודי מכיר
  cleanupDone();                                                           // ניקוי ברקע
  const rows = await listQueue();                                          // מה שמחכה
  return rows.map((r) => {  // כל שורה → "קובץ"
    queuePaths.set('sq_' + r.id, r.storage_path);                          // זוכרים איפה הקובץ
    return { id: 'sq_' + r.id, name: r.name, mimeType: r.mime ?? 'video/mp4', size: String(r.size_bytes ?? 0), // "קובץ"
      appProperties: { nmst: '1', at: r.post_at, rep: r.rep, grp: r.grp, part: String(r.part), parts: String(r.parts), title: r.title } }; // הפרטים כמו בדרייב
  }).sort((x, y) => (x.appProperties.at + x.appProperties.grp + x.appProperties.part.padStart(3, '0'))  // מיון: זמן, קבוצה, חלק
    .localeCompare(y.appProperties.at + y.appProperties.grp + y.appProperties.part.padStart(3, '0'))); // אותו סדר כמו אצל יודי
}

async function stDone(_api: unknown, files: DriveFile[]): Promise<Obj[]> { // מחליף את NMSTATUS.done: "עלה" → יוצא מהתור / עובר לפעם הבאה
  const p = files[0].appProperties, ops: Obj[] = [];                       // הפרטים + צעדי "ביטול"
  const next = (W.NMSTATUS as { next: (p: Obj) => string }).next;          // "הפעם הבאה" – החישוב של יודי
  for (const f of files) {  // כל חלק של הסרטון
    if (p.rep === 'once') { await patchQueue(rowId(f.id), { done_at: new Date().toISOString() }); ops.push({ k: 'untrash', id: f.id }); } // פעם אחת → יוצא
    else { await patchQueue(rowId(f.id), { post_at: next(p) }); ops.push({ k: 'stat', id: f.id, at: p.at }); } // חוזר → זמן הבא
  }
  return ops;                                                              // "↩️ לבטל" יודע להחזיר
}

// ---------- 3. המשימות היומיות: אותו מיזוג כמו אצל יודי ("האחרון שנגע מנצח"), רק מול טבלה ----------
let syncing = false;                                                       // סנכרון אחד בכל פעם
async function tkSync() {                                                  // מחליף את tkSync של יודי
  if (syncing) return; syncing = true;                                     // כבר רץ
  const out = $('syncOut');                                                // השורה "מסונכרן"
  try {
    if (out) out.textContent = 'מסנכרן…';                                  // מתחילים
    const TASKS = yudi<Obj[]>('TASKS');                                    // המשימות בטלפון (המערך של יודי)
    const tkHash = yudi<(t: Obj) => string>('tkHash');                     // "טביעת אצבע" של משימה (של יודי)
    const rows = await loadTasks();                                        // מה שבמסד
    const rem: Record<string, Obj> = {}, gone: Record<string, number> = {}; // משימות פעילות / שנמחקו
    rows.forEach((r) => { if (r.gone) gone[r.id] = r.gone; else rem[r.id] = { ...r.data, u: r.u }; }); // ממיינים
    const before = { ...gone };                                            // מה שכבר היה מסומן "נמחק"
    let SYNCH: Record<string, string> = {}; try { SYNCH = JSON.parse(localStorage.getItem('syncH') || '{}'); } catch { /* ריק */ } // מה היה בסנכרון הקודם
    const now = Date.now(), loc: Record<string, Obj> = {};                 // עכשיו + המשימות בטלפון
    TASKS.forEach((t) => { if (SYNCH[t.id as string] !== tkHash(t)) t.u = now; loc[t.id as string] = t; }); // שונתה כאן מאז הסנכרון הקודם
    Object.keys(SYNCH).forEach((id) => { if (!loc[id] && rem[id] && !gone[id]) gone[id] = now; }); // נמחקה כאן
    const merged: Obj[] = [];                                              // התוצאה
    new Set([...Object.keys(rem), ...Object.keys(loc)]).forEach((id) => {  // כל המשימות משני הצדדים
      const a = loc[id], b = rem[id], w = !a ? b : !b ? a : ((a.u as number || 0) >= (b.u as number || 0) ? a : b); // החדשה יותר מנצחת
      if (!w) return; if (gone[id] && gone[id] >= ((w.u as number) || 0)) return; merged.push(w); // נמחקה אחרי השינוי האחרון → לא חוזרת
    });
    const order = TASKS.map((t) => t.id);                                  // הסדר בטלפון
    merged.sort((x, y) => { const i = order.indexOf(x.id), j = order.indexOf(y.id); return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j); }); // נשמר
    const up: TaskRow[] = merged.filter((t) => !rem[t.id as string] || rem[t.id as string].u !== t.u) // רק מה שחדש/השתנה
      .map((t) => ({ id: t.id as string, data: t, u: (t.u as number) || 0, gone: null }));  // שורה במסד
    Object.keys(gone).forEach((id) => { if (!before[id] && rem[id]) up.push({ id, data: rem[id], u: (rem[id].u as number) || 0, gone: gone[id] }); }); // מחיקה חדשה
    await saveTasks(up);                                                   // שומרים במסד
    TASKS.length = 0; merged.forEach((t) => TASKS.push(t));                // הטלפון = התוצאה
    SYNCH = {}; TASKS.forEach((t) => { SYNCH[t.id as string] = tkHash(t); }); // טביעות אצבע לפעם הבאה
    try { localStorage.setItem('dailyTasks', JSON.stringify(TASKS)); localStorage.setItem('syncH', JSON.stringify(SYNCH)); localStorage.setItem('syncAt', String(now)); } catch { /* זיכרון מלא */ }
    if (out) out.textContent = '✓ מסונכרן (' + new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) + ')'; // הצליח
    const vis = (id: string) => { const e = $(id); return !!e && !e.hidden; }; // מסך גלוי?
    if ((!$('tkWiz') || $('tkWiz')!.hidden) && (vis('dailyView') || vis('nmView'))) call('dailyOpen'); // מציירים מחדש (לא באמצע עריכה)
  } catch (e) { if (out) out.textContent = '⚠️ ' + msg(e); }               // הודעה ברורה (גם "0011 עוד לא הורץ")
  finally { syncing = false; }                                             // משחררים
}

// ---------- 4. בקשות ליודי: הטקסט במסד, הצירופים בדלי, ומייל מוכן ליודי (כמו היום) ----------
async function rqSend() {                                                  // מחליף את הלחיצה על "📨 לשלוח ליודי"
  const txt = ($('rqText') as HTMLTextAreaElement).value.trim(), link = ($('rqLink') as HTMLInputElement).value.trim(); // מה נכתב
  const out = $('rqOut')!, b = $('rqSend') as HTMLButtonElement;           // הודעות + הכפתור
  const files = yudi<File[]>('RQFILES') ?? [];                             // הצירופים שנבחרו (המשתנה של יודי)
  if (!txt && !files.length && !link) { out.textContent = 'כותבים או אומרים מה רוצים (ואפשר לצרף).'; return; } // ריק
  if (b.disabled) return; b.disabled = true;                               // לא פעמיים
  try {
    const now = new Date(), id = 'r' + now.getTime().toString(36);         // מזהה כמו אצל יודי
    const saved: ReqFile[] = [];                                           // הצירופים שעלו
    for (let i = 0; i < files.length; i++) {                               // מעלים אחד-אחד
      const f = files[i];  // הקובץ הבא
      const path = await uploadMedia(f, (p) => { out.textContent = `מעלה ${i + 1} מתוך ${files.length}… ${Math.round(p * 100)}%`; }); // לדלי
      saved.push({ name: f.name, path, mime: f.type, size: f.size });       // זוכרים
    }
    await addRequest({ id, text: txt, link, files: saved });               // הבקשה במסד
    const names = saved.map((f) => f.name);                                // שמות הצירופים
    const L = call<Obj[]>('rqMineL');                                      // "הבקשות שלי" בטלפון (כמו אצל יודי)
    L.unshift({ id, at: now.toISOString(), text: txt || link || names.join(', '), folder: null }); // הבקשה החדשה ראשונה
    try { localStorage.setItem('rqMine', JSON.stringify(L.slice(0, 50))); } catch { /* מלא */ }
    const links = await Promise.all(saved.map((f) => mediaUrl(f.path, 7 * 86400).catch(() => ''))); // קישורים ליודי, תקפים שבוע
    const subj = '📨 בקשה מנחמי: ' + (txt || link || names.join(', ')).replace(/\s+/g, ' ').slice(0, 60) + ' [' + id + ']'; // נושא המייל
    const when = now.toLocaleDateString('he-IL') + ' ' + now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); // מתי
    const body = `בקשה מנחמי (${when}):\n\n${txt || '(בלי טקסט)'}${link ? '\n\n🔗 קישור: ' + link : ''}` + // גוף המייל
      (names.length ? `\n\n📎 קבצים מצורפים (${names.length}), הקישורים תקפים שבוע:\n` + saved.map((f, i) => `${f.name}: ${links[i] || '(באפליקציה)'}`).join('\n') : '') +  // רשימת הצירופים עם קישורים
      `\n\nNECHAMI-REQ:${JSON.stringify({ id, db: 'studio_requests' })}`;  // סימן למכונה של יודי: הבקשה בטבלה
    const mb = $('rqMail') as HTMLButtonElement; mb.hidden = false; b.hidden = true; // כפתור המייל (הטלפון פותח מייל רק אחרי לחיצה)
    mb.onclick = () => {                                                   // לחיצה → מייל מוכן ליודי
      const a = document.createElement('a'); a.href = 'mailto:' + yudi<string>('NM_MAIL') + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);  // קישור מייל ליודי
      a.style.display = 'none'; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 1000); // פותחים
      mb.hidden = true; b.hidden = false; out.textContent = '✓ נפתח מייל מוכן ליודי – לוחצים שם „שליחה”. כשזה יהיה מוכן – זה יופיע כאן למטה וגם יקפוץ במסך הבית.';  // חוזרים למצב רגיל + הסבר
    };
    ($('rqText') as HTMLTextAreaElement).value = ''; ($('rqLink') as HTMLInputElement).value = ''; // מנקים
    setYudi('RQFILES', []); call('rqFilesUI');                             // בלי צירופים
    out.textContent = '✓ הבקשה נשמרה. עוד לחיצה אחת למטה – לשליחה במייל ליודי.'; // השלב הבא
    call('rqOpen', true); mb.scrollIntoView({ block: 'center', behavior: 'smooth' }); // הרשימה מתעדכנת
  } catch (e) { out.textContent = '⚠️ לא נשלח: ' + msg(e) + ' – אפשר לנסות שוב.'; } // הודעה ברורה
  b.disabled = false;                                                      // אפשר שוב
}

// ---------- 5. "לפרסם בקהילה" / "לשמור בספרייה" → הספרייה של האפליקציה ----------
let cornersP: Promise<Corner[]> | null = null;                             // הפינות – טוענים פעם אחת
const corners = () => (cornersP ??= listCorners().catch((e) => { cornersP = null; throw e; })); // נכשל → ננסה שוב בפעם הבאה

async function cornerSelect(text: string, allowNone: boolean): Promise<HTMLSelectElement> { // רשימת פינות, עם ניחוש חכם
  const cs = await corners();                                              // הפינות מהמסד
  const s = document.createElement('select'); s.setAttribute('aria-label', 'לאיזו פינה'); // הרשימה
  const add = (v: string, t: string) => { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); return o; }; // שורה
  const o0 = add('', allowNone ? '📥 בלי פינה – רק בספרייה' : '— לבחור פינה —'); if (!allowNone) o0.disabled = true; // שורה ראשונה
  const top = cs.filter((c) => !c.parent_id);                              // פינות ראשיות
  top.forEach((p) => { add(p.id, `${p.icon ?? ''} ${p.title}`.trim()); cs.filter((c) => c.parent_id === p.id).forEach((c) => add(c.id, `  ↳ ${c.icon ?? ''} ${c.title}`)); }); // ופינות-משנה מתחתן
  const key = call<string>('nmSecGuess', text), folder = key ? call<string>('nmSecFolder', key) : ''; // הניחוש של יודי (מדור → תיקייה)
  const g = folder ? cs.find((c) => c.drive_folder_id === folder) : undefined; // הפינה שהייתה התיקייה הזו
  s.value = g ? g.id : '';                                                 // נבחרת מראש (אם יש)
  return s;  // הרשימה
}

const cornerName = async (id: string) => (await corners()).find((c) => c.id === id)?.title ?? 'ספרייה'; // שם פינה לפי מזהה
function typeOf(name: string, t: string) {                                 // סוג הקובץ (גם כשהדפדפן לא יודע)
  if (t) return t.split(';')[0];                                           // הדפדפן יודע
  return /\.webm$/i.test(name) ? 'video/webm' : /\.(jpe?g)$/i.test(name) ? 'image/jpeg' : /\.png$/i.test(name) ? 'image/png' // לפי הסיומת
    : /\.pdf$/i.test(name) ? 'application/pdf' : 'video/mp4';  // PDF / ברירת מחדל: סרטון
}

async function saveToLibrary(src: Src, cornerId: string | null, status: 'draft' | 'pending_review', onProg: (p: number) => void) { // קובץ לדלי + פריט בספרייה
  const me = staff(); if (!me) throw new Error('צריך להתחבר לאפליקציה');   // רק צוות
  const blob = src.blob ?? await (await fetch(src.url!)).blob();           // הקובץ (מהסטודיו / מהאתר של יודי)
  const type = typeOf(src.name, blob.type);                                // הסוג
  const file = new File([blob], src.name, { type });                       // כקובץ עם שם
  if (file.size > MAX_BYTES) throw new Error('הקובץ גדול מ-50MB. מקצרים או מכווצים ומנסים שוב'); // תקרת הדלי
  const thumb = makeThumb(file);                                           // תמונה ממוזערת – במקביל
  const path = await uploadMedia(file, onProg);                            // לדלי
  try {
    const t = await thumb; const tp = t ? await uploadThumb(t) : null;     // התמונה הממוזערת (לא חובה)
    const kind = type.startsWith('video/') ? 'video' : type.startsWith('image/') ? 'image' : 'file'; // סוג הפריט
    const title = await addItem({ title: src.name.replace(/\.[^.]{1,5}$/, '').trim() || 'מהסטודיו', corner_id: cornerId, kind, // הפריט
      storage_path: path, thumb_path: tp, mime: type, size_bytes: file.size, status }, me.uid); // שלב: טיוטה / מחכה לאישור – לעולם לא "מפורסם"
    return { title, blob: file };                                          // מה נשמר
  } catch (e) { removeMedia(path).catch(() => {}); throw e; }              // הפריט לא נשמר → מוחקים את הקובץ (שלא יישאר יתום)
}

function commPublish(src: Src, btn: HTMLButtonElement, out: HTMLElement, cornerId: string) { // מחליף את commPublish: נשלח לאישור של נחמי
  if (btn.disabled) return; btn.disabled = true;                           // לא פעמיים
  const old = btn.textContent; btn.textContent = 'שולח…'; out.textContent = ''; // מצב
  (async () => {  // ברקע (הכפתור כבר מראה "שולח…")
    await saveToLibrary(src, cornerId, 'pending_review', (p) => { btn.textContent = `מעלה… ${Math.round(p * 100)}%`; }); // לדלי + "מחכה לאישור"
    const nm = await cornerName(cornerId);                                 // שם הפינה
    const PUB = yudi<Obj>('PUB'); PUB[src.key] = 'sb:' + nm; call('pubSave'); // זוכרים שנשלח (כמו אצל יודי)
    btn.textContent = '✓ נשלח לאישור';                                      // הכפתור
    out.textContent = staff()?.role === 'admin'                            // ההסבר
      ? `✓ נשמר ב„מחכה לאישור” באפליקציה, בפינה ${nm}. מאשרים שם – ורק אז זה עולה לקהל.`  // לנחמי
      : `✓ נשלח לנחמי לאישור, בפינה ${nm}. אחרי שהיא מאשרת – זה מופיע לקהל.`;  // לעורך
  })().catch((e) => { btn.disabled = false; btn.textContent = old; out.textContent = '⚠️ ' + msg(e); }); // נכשל → אפשר שוב
}

function pubBtn(src: Src, out: HTMLElement) {                              // מחליף את pubBtn: בוחרים פינה מהאפליקציה
  const w = document.createElement('span'); w.style.cssText = 'display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center'; // עטיפה
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost btn-small'; w.appendChild(b); // הכפתור
  const was = yudi<Obj>('PUB')[src.key];                                   // כבר נשלח/פורסם?
  if (was) {                                                               // כן → רק מראים
    b.textContent = typeof was === 'string' && was.startsWith('sb:') ? '✓ נשלח לאישור – ' + was.slice(3) // מהגרסה הזו
      : '✓ פורסם' + (typeof was === 'string' ? ' ב' + call<string>('nmSecName', was) : ' בקהילה'); // מהדרייב (לפני)
    b.disabled = true; return w;  // נעול
  }
  b.textContent = '📤 לפרסם בקהילה';                                        // כמו אצל יודי
  b.onclick = async () => {  // לחיצה
    b.disabled = true;                                                     // טוען
    let sel: HTMLSelectElement;  // רשימת הפינות
    try { sel = await cornerSelect((src.hint || '') + ' ' + src.name, false); } // הפינות + ניחוש
    catch (e) { b.disabled = false; out.textContent = '⚠️ ' + msg(e); return; } // אין רשת / אין טבלה
    const go = document.createElement('button'); go.type = 'button'; go.className = 'btn btn-gold btn-small'; go.textContent = '✓ לשלוח לאישור בפינה הזו'; // אישור
    b.hidden = true; w.append(sel, go);                                    // מציגים
    out.textContent = 'לאיזו פינה? בחרתי את המתאימה – אפשר לשנות. נחמי מאשרת לפני שזה עולה לקהל.'; // הסבר
    go.onclick = () => { if (!sel.value) { out.textContent = 'בוחרים פינה.'; sel.focus(); return; } sel.disabled = true; commPublish(src, go, out, sel.value); }; // שולחים
  };
  return w;
}

function libSaveBtn(src: Src, out: HTMLElement) {                          // מחליף את libSaveBtn: לספרייה של האפליקציה, בלי לפרסם
  const w = document.createElement('span'); w.style.cssText = 'display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center;width:100%'; // עטיפה
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost btn-small'; w.appendChild(b); // הכפתור
  const LIBSAVED = yudi<Record<string, string>>('LIBSAVED');               // מה כבר נשמר (של יודי)
  if (LIBSAVED[src.key]) { b.textContent = '✓ נשמר בספרייה ב„' + LIBSAVED[src.key] + '”'; b.disabled = true; return w; } // כבר
  b.textContent = '📚 לשמור בספרייה (בלי לפרסם)';                           // כמו אצל יודי
  b.onclick = async () => {  // לחיצה
    b.disabled = true;                                                     // טוען
    let sel: HTMLSelectElement;  // רשימת הפינות
    try { sel = await cornerSelect((src.hint || '') + ' ' + src.name, true); } // הפינות (+ "בלי פינה")
    catch (e) { b.disabled = false; out.textContent = '⚠️ ' + msg(e); return; } // נכשל
    const go = document.createElement('button'); go.type = 'button'; go.className = 'btn btn-gold btn-small'; go.textContent = '✓ לשמור כאן'; // אישור
    b.hidden = true; w.append(sel, go); out.textContent = 'לאיזו פינה בספרייה? אפשר גם בלי פינה.'; // הסבר
    go.onclick = async () => {  // שמירה
      go.disabled = true; sel.disabled = true;                             // לא פעמיים
      try {
        const r = await saveToLibrary(src, sel.value || null, 'draft', (p) => { out.textContent = `שומר בספרייה… ${Math.round(p * 100)}%`; }); // טיוטה פרטית
        const where = sel.value ? await cornerName(sel.value) : 'ספרייה';  // איפה
        LIBSAVED[src.key] = where; try { localStorage.setItem('libSaved', JSON.stringify(LIBSAVED)); } catch { /* מלא */ } // זוכרים (כמו אצל יודי)
        sel.remove(); go.remove(); b.hidden = false; b.textContent = '✓ נשמר בספרייה ב„' + where + '”'; // הכפתור
        out.textContent = '✓ נשמר בספרייה של האפליקציה בלבד – לא פורסם בקהילה.'; // הסבר
        setTimeout(() => (W.NMSTATUS as { ask: Fn }).ask({ name: src.name, blob: r.blob, mime: r.blob.type } as never, drive as never), 300); // "גם לסטטוס?" (כמו אצל יודי)
      } catch (e) { go.disabled = false; sel.disabled = false; out.textContent = '⚠️ ' + msg(e); } // נכשל
    };
  };
  return w;
}

// ---------- 6. מוזיקה ----------
async function musicFiles() {                                              // מחליף את musicFiles: השירים מהטבלה (הקבצים בדלי)
  const label: Record<string, string> = { shabbat: '🕯️ שבת וחג', ...Object.fromEntries(yudi<[string, string][]>('NM_MUSIC') ?? []) }; // שמות הסגנונות של יודי (+ שבת וחג – יש לו תיקייה כזו, בלי בחירה אוטומטית)
  return (await listMusic()).map((r) => {  // כל שיר
    musicPaths.set('mu_' + r.id, r.storage_path);                          // "▶" ו-"✓ זה" מורידים דרך dApi המדומה
    return { id: 'mu_' + r.id, name: r.title, style: label[r.style] ?? r.style, mime: r.mime ?? 'audio/mpeg' }; // כמו מהדרייב
  });
}

// ---------- 7. מסכים שעברו לאפליקציה ----------
function appLink(box: HTMLElement | null, text: string, hash: string) {   // הודעה + קישור למסך באפליקציה
  if (!box) return;  // אין איפה להציג
  box.innerHTML = '';                                                      // מנקים
  const p = document.createElement('span'); p.className = 'note'; p.style.cssText = 'display:block;text-align:center;margin:0 0 8px'; p.textContent = text; // ההסבר (span – גם בתוך <p>)
  const a = document.createElement('a'); a.className = 'btn btn-gold'; a.href = '../#' + hash; a.textContent = '↩ לפתוח באפליקציה'; a.style.textDecoration = 'none'; // הקישור
  box.append(p, a);  // מציגים
}
function libOpen() {                                                       // מחליף את libOpen (הספרייה בדרייב)
  appLink($('libList'), 'הספרייה עברה לאפליקציה: כל מה שנשמר מהסטודיו נמצא שם, לפי פינות.', '/admin/library'); // לספרייה של האפליקציה
  ['libShow', 'undoShow'].forEach((id) => { const e = $(id); if (e) e.hidden = true; }); // כפתורים של הדרייב – מוסתרים
}
async function apLoad() {                                                  // מחליף את apLoad (סרטונים לאישור בדרייב)
  appLink($('apOut'), 'האישורים עברו לאפליקציה – למסך „מחכה לאישור”.', '/admin/review'); // לשם
  const l = $('apList'), f = $('apFix'); if (l) l.innerHTML = ''; if (f) f.innerHTML = ''; // בלי רשימות ישנות
}
async function apCount() {                                                 // מחליף את apCount: המונה בבית – מהספרייה של האפליקציה
  const n = await pendingCount(); const t = $('hApproveTxt');              // כמה מחכים
  if (n !== null && t) t.textContent = call<string>('apTxt', n, 0);        // הכיתוב של יודי
}

// ---------- 8. התקנה ----------
export function installGoogleFree() {                                      // רץ מיד כשהגשר נטען (לפני שהדף מוצג)
  W.gToken = () => (staff() ? Promise.resolve('supabase') : Promise.reject(new Error('צריך להתחבר לאפליקציה'))); // "כרטיס": הכניסה של האפליקציה
  W.dApi = drive;                                                          // "דרייב" מדומה
  W.tkSync = tkSync;                                                       // משימות
  W.stPosted = async () => {                                               // "כבר הועלה" לסרטוני הסדרות
    const P = await loadPosted();                                          // מהמסד
    const cut = call<string>('ymd', new Date(Date.now() - 14 * 864e5));    // לפני 14 יום
    const old = Object.keys(P).filter((k) => (k.split('@')[1] || '9') < cut); // ישנים
    if (old.length) { prunePosted(old).catch(() => {}); old.forEach((k) => delete P[k]); } // מנקים (כמו אצל יודי)
    return P;  // כמו הקובץ הישן
  };
  W.stPostedSet = (key: string, on: boolean) => setPosted(key, on);        // סימון / ביטול
  const send = $('rqSend'); if (send) send.onclick = rqSend;               // "📨 לשלוח ליודי"
  const origAnswers = W.rqAnswers as () => Promise<Record<string, Obj>>;   // התשובות מהאתר של יודי (answers.json)
  W.rqAnswers = async () => {                                              // + תשובות שנכתבו במסד
    const A = (await origAnswers()) ?? {};                                 // מהאתר של יודי
    try {
      const mine = call<{ id: string }[]>('rqMineL').map((r) => r.id);     // הבקשות שלי
      const db = await requestAnswers(mine);                               // מהמסד
      for (const [id, v] of Object.entries(db)) if (!A[id] || A[id].status !== 'done') A[id] = { ...(A[id] ?? {}), ...v }; // המסד משלים
    } catch { /* לא קריטי */ }
    return A;  // התשובות
  };
  W.pubBtn = pubBtn; W.commPublish = commPublish; W.libSaveBtn = libSaveBtn; // פרסום / ספרייה
  W.musicFiles = musicFiles;                                               // שירים
  W.libOpen = libOpen; W.libFetch = async () => libOpen(); W.apLoad = apLoad; W.apCount = apCount; // מסכים שעברו לאפליקציה
  W.nmSecPublic = () => Promise.resolve();                                 // בלי הגיליון של גוגל (המדורים = הפינות במסד)
  W.nmItemsLoad = () => Promise.resolve(null);                             // בלי הגיליון של גוגל
  W.nmSecAnnounce = () => {}; W.nmItemAnnounce = () => {};                 // בלי טופס גוגל
  const NMS = W.NMSTATUS as Obj | undefined;                               // מאגר הסטטוס (המודול המשותף של יודי)
  if (NMS) {  // המודול נטען
    const add = NMS.add as (s: unknown, api: unknown, d: unknown) => unknown; // המסך "להעלאה לסטטוס" של יודי – נשאר שלו
    NMS.add = (s: unknown, _api: unknown, done: unknown) => add(s, drive, done); // ...רק שומר דרך הדרייב המדומה
    const ask = NMS.ask as (s: unknown, api: unknown) => unknown;          // "גם לסטטוס?"
    NMS.ask = (s: unknown) => ask(s, drive);                               // ...אותו דבר
    NMS.list = stList; NMS.done = stDone; NMS.folder = async () => STATUS_FOLDER; // התור מהמסד
  }
  const LIB = W.NMLIB as Obj | undefined;                                  // כלי הספרייה של יודי
  if (LIB) {  // המודול נטען
    const trash = LIB.trash as (api: unknown, id: string) => Promise<Obj[]>; // מחיקה בדרייב
    LIB.trash = async (api: unknown, id: string) => {                      // סרטון מהמאגר → יוצא מהתור (אפשר לבטל)
      if (!isQ(id)) return trash(api, id);                                 // קובץ דרייב ישן → הקוד של יודי (ייכשל עם הודעה)
      await patchQueue(rowId(id), { done_at: new Date().toISOString() });  // יוצא מהמאגר
      return [{ k: 'untrash', id }];                                       // "↩️ לבטל" מחזיר
    };
  }
  const ADM = W.NMADMIN as Obj | undefined;                                // חלון הניהול של יודי (כניסה עם גוגל)
  if (ADM) ADM.open = () => { location.href = '../#/admin/stats'; };       // → המסך של האפליקציה
}

export function afterOpen() {                                              // אחרי שהגשר אישר "צוות"
  try {
    const GT = yudi<{ tok: string | null; exp: number }>('GT');            // ה"כרטיס" של יודי – הקוד שלו בודק אותו לפני פעולות ברקע
    if (GT) { GT.tok = 'supabase'; GT.exp = Number.MAX_SAFE_INTEGER; }     // "מחובר" (בלי גוגל)
  } catch { /* אין */ }
  const vis = (id: string) => { const e = $(id); return !!e && !e.hidden; }; // מסך גלוי?
  if (vis('libView')) libOpen();                                           // נפתח ישר בספרייה (‎#lib)
  if (vis('apView')) apLoad();                                             // נפתח ישר באישורים (‎#approve)
  tkSync().catch(() => {});                                                // סנכרון משימות (כמו אחרי כניסה אצל יודי)
  apCount().catch(() => {});                                               // מונה "לאישור"
  try { call('stCheck'); } catch { /* אין */ }                             // מה מחכה לסטטוס
}
