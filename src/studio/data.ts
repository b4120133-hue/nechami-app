// הנתונים המשותפים של הסטודיו – במסד (Supabase) במקום קבצי JSON בדרייב, גיליונות וטפסים של גוגל.
// הטבלאות נוצרות ב-supabase/migrations/0011_studio_data.sql. כל עוד היא לא הורצה – כל פעולה כאן נכשלת בהודעה ברורה בעברית (לא קריסה).
import { supabase } from '../lib/supabase';                                // אותו חיבור ואותה כניסה כמו באפליקציה

export const NOT_READY = 'החלק הזה עוד לא הופעל במסד (צריך להריץ את 0011_studio_data.sql). שאר הסטודיו עובד'; // הטבלה עוד לא קיימת

type PgErr = { code?: string; message?: string; status?: number } | null;  // שגיאה של המסד

export function dbError(e: PgErr, what: string): Error {                   // שגיאת מסד → משפט בעברית
  const code = e?.code ?? '';                                              // קוד השגיאה
  if (code === 'PGRST205' || code === '42P01' || /schema cache|does not exist/i.test(e?.message ?? '')) return new Error(NOT_READY); // אין טבלה
  if (code === '42501' || /row-level|permission/i.test(e?.message ?? '')) return new Error(what + ' – אין הרשאה'); // חסום בכללי המסד
  return new Error(what + ' לא הצליח. בודקים שיש אינטרנט ומנסים שוב');    // כל השאר (בדרך כלל רשת)
}

// ---------- 1. המשימות היומיות (במקום הקובץ המשותף בדרייב) ----------
export type TaskRow = { id: string; data: Record<string, unknown>; u: number; gone: number | null }; // משימה אחת במסד

export async function loadTasks(): Promise<TaskRow[]> {                    // כל המשימות (גם שנמחקו – כדי לדעת שנמחקו)
  const { data, error } = await supabase.from('studio_tasks').select('id,data,u,gone').limit(2000); // מעט שורות – הכול בבת אחת
  if (error) throw dbError(error, 'הסנכרון');                              // טבלה חסרה / רשת
  return (data ?? []) as TaskRow[];                                        // השורות
}

export async function saveTasks(rows: TaskRow[]): Promise<void> {          // שמירת משימות שהשתנו (חדשה / עדכון / מחיקה)
  if (!rows.length) return;                                                // אין מה לשמור
  const { error } = await supabase.from('studio_tasks').upsert(rows, { onConflict: 'id' }); // לפי המזהה של המשימה
  if (error) throw dbError(error, 'הסנכרון');                              // נכשל
}

// ---------- 2. "כבר הועלה לסטטוס" לסרטוני הסדרות (במקום status-posted.json) ----------
export async function loadPosted(): Promise<Record<string, number>> {      // {סדרה@תאריך: מתי סומן}
  const { data, error } = await supabase.from('studio_status_posted').select('key,posted_at').limit(5000); // כל הסימונים
  if (error) throw dbError(error, 'מאגר הסטטוס');                          // נכשל
  const out: Record<string, number> = {};                                  // כמו הקובץ הישן
  for (const r of data ?? []) out[r.key as string] = Date.parse(r.posted_at as string) || Date.now(); // מפתח → זמן
  return out;  // התוצאה
}

export async function setPosted(key: string, on: boolean): Promise<void> { // סימון / ביטול סימון
  const q = on ? supabase.from('studio_status_posted').upsert({ key }, { onConflict: 'key' }) // מסמנים
    : supabase.from('studio_status_posted').delete().eq('key', key);      // מבטלים
  const { error } = await q;                                               // שולחים
  if (error) throw dbError(error, 'הסימון');                               // נכשל
}

export async function prunePosted(keys: string[]): Promise<void> {         // ניקוי סימונים ישנים (כמו בקוד של יודי: מעל 14 יום)
  if (keys.length) await supabase.from('studio_status_posted').delete().in('key', keys.slice(0, 200)); // לא קריטי אם נכשל
}

// ---------- 3. מאגר הסטטוס (במקום התיקייה "📱 להעלאה לסטטוס" בדרייב) ----------
export type QueueRow = { id: string; grp: string; part: number; parts: number; title: string; post_at: string; rep: string;  // סרטון (או חלק) בתור
  name: string; storage_path: string; mime: string | null; size_bytes: number | null; done_at: string | null }; // סרטון (או חלק) בתור
const QF = 'id,grp,part,parts,title,post_at,rep,name,storage_path,mime,size_bytes,done_at'; // השדות

export async function listQueue(): Promise<QueueRow[]> {                   // מה שמחכה לעלות (בלי מה שכבר עלה)
  const { data, error } = await supabase.from('studio_status_queue').select(QF).is('done_at', null).order('post_at').limit(500); // לפי הזמן
  if (error) throw dbError(error, 'מאגר הסטטוס');                          // נכשל
  return (data ?? []) as QueueRow[];                                       // השורות
}

export async function oldDone(days: number): Promise<QueueRow[]> {         // מה שכבר עלה לפני יותר מכמה ימים (לניקוי הקבצים)
  const before = new Date(Date.now() - days * 864e5).toISOString();        // הגבול
  const { data } = await supabase.from('studio_status_queue').select(QF).lt('done_at', before).limit(50); // מעט בכל פעם
  return (data ?? []) as QueueRow[];                                       // אם נכשל – פשוט לא מנקים עכשיו
}

export async function addQueue(r: Omit<QueueRow, 'id' | 'done_at'>): Promise<string> { // סרטון חדש בתור
  const { data, error } = await supabase.from('studio_status_queue').insert(r).select('id').single(); // שומרים ומקבלים מזהה
  if (error || !data) throw dbError(error, 'השמירה במאגר הסטטוס');         // נכשל
  return data.id as string;                                                // המזהה
}

export async function patchQueue(id: string, patch: Partial<Pick<QueueRow, 'post_at' | 'rep' | 'done_at'>>): Promise<void> { // זמן חדש / "עלה" / ביטול
  const { error } = await supabase.from('studio_status_queue').update(patch).eq('id', id); // מעדכנים שורה אחת
  if (error) throw dbError(error, 'העדכון במאגר הסטטוס');                  // נכשל
}

export async function deleteQueue(id: string): Promise<void> {             // מחיקה סופית (אחרי שהקובץ נוקה)
  await supabase.from('studio_status_queue').delete().eq('id', id);        // לא קריטי אם נכשל
}

// ---------- 4. בקשות ליודי / ל-Claude (במקום התיקייה "📨 בקשות ל-Claude" בדרייב) ----------
export type ReqFile = { name: string; path: string; mime: string; size: number }; // צירוף אחד
export async function addRequest(r: { id: string; text: string; link: string; files: ReqFile[] }): Promise<void> { // בקשה חדשה
  const { error } = await supabase.from('studio_requests').insert({ id: r.id, body: r.text, link: r.link, files: r.files });      // המסד ממלא: מי, מתי, "חדש"
  if (error) throw dbError(error, 'שמירת הבקשה');                          // נכשל
}

export async function requestAnswers(ids: string[]): Promise<Record<string, { status: string; answer?: string }>> { // תשובות שנכתבו במסד
  if (!ids.length) return {};                                              // אין בקשות שלי
  const { data, error } = await supabase.from('studio_requests').select('id,status,answer').in('id', ids.slice(0, 100)); // רק שלי
  if (error) return {};                                                    // אין טבלה / אין רשת – נשארים עם התשובות מהאתר של יודי
  const out: Record<string, { status: string; answer?: string }> = {};     // כמו answers.json
  for (const r of data ?? []) if (r.status && r.status !== 'new') out[r.id as string] = { status: r.status as string, ...(r.answer ? { answer: r.answer as string } : {}) }; // רק מה שהתקדם
  return out;  // התוצאה
}

// ---------- 5. מוזיקה לסרטונים ולתזכורות (במקום התיקייה "🎵 מוזיקה" בדרייב) ----------
export type MusicRow = { id: string; style: string; title: string; storage_path: string; mime: string | null }; // שיר אחד
export async function listMusic(): Promise<MusicRow[]> {                   // כל השירים
  const { data, error } = await supabase.from('studio_music').select('id,style,title,storage_path,mime').order('style').order('sort').limit(500); // לפי סגנון
  if (error) throw dbError(error, 'רשימת השירים');                          // נכשל
  return (data ?? []) as MusicRow[];                                       // השירים
}

// ---------- 6. פינות ופריטים (הספרייה של האפליקציה, במקום מדורי הקהילה בדרייב והגיליון של גוגל) ----------
export type Corner = { id: string; parent_id: string | null; title: string; icon: string | null; drive_folder_id: string | null; sort: number }; // פינה
export async function listCorners(): Promise<Corner[]> {                   // כל הפינות (צוות רואה גם פינות פרטיות)
  const { data, error } = await supabase.from('corners').select('id,parent_id,title,icon,drive_folder_id,sort').order('sort'); // לפי הסדר
  if (error) throw dbError(error, 'רשימת הפינות');                          // נכשל
  return (data ?? []) as Corner[];                                         // הפינות
}

export type NewItem = { title: string; corner_id: string | null; kind: 'video' | 'image' | 'file'; storage_path: string;  // פריט חדש מהסטודיו
  thumb_path: string | null; mime: string | null; size_bytes: number; status: 'draft' | 'pending_review' }; // פריט חדש מהסטודיו
export async function addItem(it: NewItem, uid: string): Promise<string> { // פריט בספרייה של האפליקציה (לעולם לא "מפורסם" מכאן)
  const row = { ...it, source: 'studio', created_by: uid };                // מאיפה ובשם מי (כלל המסד דורש)
  let { error } = await supabase.from('items').insert(row);                // ניסיון ראשון
  let title = it.title;                                                    // השם שנשמר בפועל
  if (error?.code === '23505') {                                           // כבר יש פריט בשם הזה בפינה → מוסיפים שעה לשם
    title = `${it.title} · ${new Date().toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}`;  // שם + תאריך ושעה
    ({ error } = await supabase.from('items').insert({ ...row, title }));   // ניסיון שני
  }
  if (error) throw dbError(error, 'השמירה בספרייה');                        // נכשל
  return title;                                                            // השם שנשמר
}

export async function pendingCount(): Promise<number | null> {             // כמה מחכים לאישור של נחמי (למונה בבית)
  const { count, error } = await supabase.from('items').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'); // רק מספר
  return error ? null : count ?? 0;                                        // נכשל → לא משנים את הכיתוב
}
