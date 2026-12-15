// גיבוי לדרייב: כל הקבצים של האפליקציה (סרטונים, תמונות) וכל הנתונים, לתיקייה בדרייב של מי שמחובר לגוגל (יודי).
// כל פעם מעתיקים רק מה שחדש או השתנה. "manifest.json" בתיקייה זוכר מה כבר הועתק. כל קובץ נבדק לפי הגודל אחרי ההעתקה.
import { supabase } from './supabase';                           // המסד והאחסון (בהרשאות המנהלת)
import { driveToken } from './drive';                            // חלון האישור של גוגל

const ROOT = 'גיבוי – הקהילה של נחמי';                            // שם התיקייה הראשית בדרייב
const API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
type Seen = Record<string, { e: string; s: number; id: string }>; // מה כבר בדרייב: לכל קובץ – גרסה, גודל, מזהה
interface File { b: string; n: string; s: number; e: string }    // קובץ באחסון של האפליקציה
export interface Progress { stage: string; done: number; total: number; bytes: number; skipped: number; failed: string[] }

async function g(path: string, init: RequestInit = {}): Promise<Response> { // קריאה לדרייב עם האישור (ושוב אם פג)
  for (let i = 0; i < 2; i++) {
    const r = await fetch(path, { ...init, headers: { ...(init.headers ?? {}), Authorization: 'Bearer ' + await driveToken() } });
    if (r.status !== 401) return r;                               // פג → driveToken יבקש חדש
  }
  throw new Error('גוגל לא אישר את החיבור לדרייב. לוחצים שוב');
}
async function find(name: string, parent: string | null, folder: boolean): Promise<string | null> { // קובץ / תיקייה לפי שם
  const q = [`name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`, 'trashed = false', folder ? `mimeType = '${FOLDER}'` : `mimeType != '${FOLDER}'`, ...(parent ? [`'${parent}' in parents`] : ["'root' in parents"])].join(' and ');
  const r = await g(`${API}?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`);
  if (!r.ok) throw new Error('הדרייב לא ענה (' + r.status + ')');
  return (await r.json()).files?.[0]?.id ?? null;
}
async function folder(name: string, parent: string | null): Promise<string> { // תיקייה: קיימת, או חדשה
  const have = await find(name, parent, true); if (have) return have;
  const r = await g(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: parent ? [parent] : [] }) });
  if (!r.ok) throw new Error('לא הצלחנו ליצור תיקייה בדרייב (' + r.status + ')');
  return (await r.json()).id;
}
async function put(blob: Blob, name: string, parent: string, replace?: string): Promise<{ id: string; size: number }> { // העלאה (או החלפה של קובץ קיים)
  const init = await g(replace ? `https://www.googleapis.com/upload/drive/v3/files/${replace}?uploadType=resumable&fields=id,size`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size', {
    method: replace ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) },
    body: JSON.stringify(replace ? {} : { name, parents: [parent] }) });
  if (!init.ok) throw new Error('הדרייב לא אישר העלאה (' + init.status + ')');
  const up = await fetch(init.headers.get('Location')!, { method: 'PUT', body: blob }); // הקובץ עצמו
  if (!up.ok) throw new Error('ההעלאה נכשלה (' + up.status + ')');
  const j = await up.json(); return { id: j.id, size: Number(j.size) };
}
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' }); // 2026-12-15

export async function runBackup(onP: (p: Progress) => void, stop: () => boolean): Promise<Progress> {
  const p: Progress = { stage: 'מתחברים לדרייב…', done: 0, total: 0, bytes: 0, skipped: 0, failed: [] }; onP({ ...p });
  const root = await folder(ROOT, null);                          // התיקייה הראשית
  const dataDir = await folder('נתונים', root);                   // טבלאות, לפי תאריך
  p.stage = 'שומרים את הנתונים…'; onP({ ...p });
  const { data: rows, error: e1 } = await supabase.rpc('backup_data'); // כל הטבלאות
  if (e1) throw new Error('לא הצלחנו לקרוא את הנתונים מהאפליקציה');
  const json = new Blob([JSON.stringify(rows)], { type: 'application/json' });
  const day = `נתונים-${today()}.json`, old = await find(day, dataDir, false); // אותו יום → מחליפים
  const saved = await put(json, day, dataDir, old ?? undefined);
  if (saved.size !== json.size) throw new Error('קובץ הנתונים לא נשמר שלם בדרייב');

  const { data: list, error: e2 } = await supabase.rpc('backup_files'); // כל הקבצים באחסון
  if (e2) throw new Error('לא הצלחנו לקרוא את רשימת הקבצים');
  const files = list as File[];
  const manId = await find('manifest.json', root, false);         // מה כבר הועתק בפעמים הקודמות
  let seen: Seen = {};
  if (manId) { const r = await g(`${API}/${manId}?alt=media`); if (r.ok) seen = await r.json().catch(() => ({})); }
  const todo = files.filter((f) => seen[`${f.b}/${f.n}`]?.e !== f.e); // חדש / השתנה
  p.total = todo.length; p.skipped = files.length - todo.length; p.stage = 'מעתיקים קבצים…'; onP({ ...p });
  const dirs: Record<string, string> = {};
  let man = manId;
  const saveMan = async () => { const b = new Blob([JSON.stringify(seen)], { type: 'application/json' }); man = (await put(b, 'manifest.json', root, man ?? undefined)).id; };
  for (const f of todo) {                                         // אחד-אחד (לא מעמיס על הטלפון / הרשת)
    if (stop()) { p.stage = 'נעצר. בפעם הבאה ממשיכים מכאן'; break; }
    try {
      dirs[f.b] ??= await folder(f.b, root);                      // תיקייה לכל סוג (media, thumbs…)
      const { data: blob, error } = await supabase.storage.from(f.b).download(f.n); // מהאחסון של האפליקציה
      if (error || !blob) throw new Error('הורדה');
      if (blob.size !== f.s) throw new Error('גודל לא תואם');
      const k = `${f.b}/${f.n}`, up = await put(blob, f.n.replace(/\//g, '__'), dirs[f.b], seen[k]?.id); // מחליפים אם כבר היה
      if (up.size !== f.s) throw new Error('נשמר חלקי');           // בדיקה: הדרייב קיבל את כל הקובץ
      seen[k] = { e: f.e, s: f.s, id: up.id }; p.bytes += f.s;
    } catch (x) { p.failed.push(`${f.b}/${f.n} (${(x as Error).message})`); }
    p.done++; onP({ ...p });
    if (p.done % 10 === 0) await saveMan();                       // שומרים התקדמות כל 10 קבצים
  }
  await saveMan();
  if (!stop()) await supabase.from('backup_runs').insert({ files: p.done - p.failed.length, bytes: p.bytes, failed: p.failed.length }); // נרשם: גיבוי הושלם (התזכורת נעלמת)
  if (!stop()) p.stage = p.failed.length ? `הסתיים, ${p.failed.length} קבצים לא הועתקו – לוחצים שוב כדי לנסות אותם` : 'הגיבוי הסתיים ✓';
  onP({ ...p }); return p;
}

export async function lastBackup(): Promise<string | null> {      // מתי הסתיים הגיבוי האחרון (null = עוד לא היה)
  const { data, error } = await supabase.from('backup_runs').select('at').order('at', { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0]?.at ?? null;
}
