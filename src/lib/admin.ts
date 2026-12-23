// פעולות הצוות (נחמי ועורכים). המסד עצמו בודק הרשאות – גם אם מישהו ינסה לעקוף את המסך, הוא ייחסם.
import { supabase } from './supabase';                                     // החיבור למסד
import { driveToken, moveToFolder } from './drive';                       // הדרייב (המסכים האלה רק לצוות)
import type { Item, ItemStatus, PublicRequest } from './types';            // תיאורי נתונים
import { likeWord, matches, words } from './months';        // חיפוש שמתעלם מגרש
import { notifyPublished } from './push';                           // התראה לטלפונים אחרי פרסום

const F = 'id,corner_id,title,kind,body,url,drive_file_id,storage_path,mime,thumb_path,status,source,created_by,published_at,created_at,updated_at,expires_at,published_to,advertiser_id,size_bytes,duration_s,allow_download,publish_at,publish_quiet,coupon_code,coupon_store,coupon_deal,pinned,off_new'; // שדות פריט

const myId = async () => (await supabase.auth.getSession()).data.session?.user.id; // מי אני – מהטלפון, בלי לשאול את השרת (המסד בודק ממילא)

export const IN_LIBRARY: ItemStatus[] = ['draft', 'pending_review', 'changes_requested', 'published']; // "הכול" בספרייה – בלי מה שהוסר (הוא בלשונית "הוסר")

export async function listItems(o: { status?: ItemStatus[]; mine?: string; q?: string; limit?: number } = {}): Promise<Item[]> { // רשימת פריטים לספרייה
  const q = o.q && o.q.trim().length >= 2 ? o.q : null;                   // חיפוש בשם: כל המילים, בכל סדר, עם או בלי גרש
  const max = o.limit ?? 5000, step = 1000;                                // הכול (לא רק 200 האחרונים), בחבילות של 1000
  const rows: Item[] = [];
  for (let from = 0; from < max; from += step) {                           // חבילה אחרי חבילה
    let r = supabase.from('items').select(F).order('updated_at', { ascending: false }).order('id').range(from, Math.min(from + step, max) - 1); // החדשים קודם
    if (o.status?.length) r = r.in('status', o.status);                   // סינון לפי שלב
    if (o.mine) r = r.eq('created_by', o.mine);                           // רק מה שאני שלחתי
    if (q) for (const w of words(q)) r = r.ilike('title', likeWord(w));    // במסד – רחב
    const { data, error } = await r;
    if (error) throw error;
    rows.push(...((data ?? []) as Item[]));                                // מוסיפים
    if ((data ?? []).length < Math.min(step, max - from)) break;           // חבילה לא מלאה = נגמר
  }
  return q ? rows.filter((i) => matches(i.title, q)) : rows;               // וכאן – מדויק
}

export async function cornerStock(cornerIds: string[]): Promise<Item[]> { // מה ששמור בספרייה לפינה, ועוד לא בקהילה
  const { data, error } = await supabase.from('items').select(F).in('corner_id', cornerIds).in('status', ['draft', 'pending_review']).order('updated_at', { ascending: false }).limit(400);
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function fullItem(id: string): Promise<Item | null> {         // פריט אחד עם כל השדות (לניהול)
  const { data, error } = await supabase.from('items').select(F).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Item | null;
}

export async function updateItem(id: string, patch: Partial<Item>) {      // שינוי פריט (שם, פינה, תאריך סיום, שלב)
  const { error } = await supabase.from('items').update(patch).eq('id', id);
  if (error) throw new Error(error.code === '23505' ? 'כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם'
    : 'השמירה לא הצליחה' + (error.code === '42501' ? ' – אין הרשאה' : '. בדקו שיש אינטרנט ונסו שוב'));
}

export async function createItem(it: Partial<Item>) {                      // פריט חדש (אחרי העלאה)
  const uid = await myId();                                                // מי מעלה
  const { error } = await supabase.from('items').insert({ ...it, created_by: uid });
  if (error) throw new Error(error.code === '23505' ? 'כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם' : 'השמירה לא הצליחה. בדקו שיש אינטרנט ונסו שוב');
}

// ---------- הדרייב כמו במערכת הישנה: מה שבתיקיות הקהילה – גלוי לקהל; הספרייה – פרטית ----------
export const ARCHIVE_FOLDER = '1CKHmyoxxuIrrBU9o185s9WTbgCkS6Or8';        // "🗑️ הורד מהקהילה" בספרייה של יודי (פרטי)
export const INBOX_FOLDER = '1kkZ56H5SJ-UrWKVupQ0x9ELdQ9vM6ZeB';          // "📥 למיון" בספרייה (פרטי) – מה שנשמר בספרייה בלבד
export const PENDING_FOLDER = '1fV1d2_7pbMmXN9kDHQZ52nIK0vXSw2Gy';        // "✅ לאישור של נחמי" בספרייה (פרטי) – מה שעורך שולח

export async function cornerFolder(cornerId: string | null): Promise<string | null> { // תיקיית הדרייב של הפינה (או של פינת-האם)
  if (!cornerId) return null;
  const { data: c } = await supabase.from('corners').select('drive_folder_id,parent_id').eq('id', cornerId).maybeSingle();
  if (c?.drive_folder_id) return c.drive_folder_id;                        // לפינה יש תיקייה משלה
  if (!c?.parent_id) return null;
  const { data: p } = await supabase.from('corners').select('drive_folder_id').eq('id', c.parent_id).maybeSingle();
  return p?.drive_folder_id ?? null;                                       // אחרת – של פינת-האם
}

export async function titleTaken(title: string, cornerId: string | null, exceptId?: string) { // יש כבר פריט פעיל בשם הזה בפינה?
  let r = supabase.from('items').select('id').eq('title', title.trim()).neq('status', 'archived').limit(1);
  r = cornerId ? r.eq('corner_id', cornerId) : r.is('corner_id', null);   // באותה פינה
  if (exceptId) r = r.neq('id', exceptId);                                 // חוץ מהפריט עצמו
  const { data } = await r;
  return !!data?.length;
}

const inDrive = (item: Item) => !!item.drive_file_id && !item.storage_path; // פריט ישן שהקובץ שלו עדיין בדרייב (אצלנו – אין מה להזיז)

export async function publishItem(item: Item, patch: Partial<Item> = {}) { // פרסום. קובץ אצלנו: רק שינוי במסד. פריט ישן: קודם הקובץ לתיקיית הקהילה בדרייב
  const ready = inDrive(item) ? driveToken() : null;                       // חלון Google (רק לפריט ישן) – מיד, עוד בתוך הלחיצה
  const corner = patch.corner_id !== undefined ? patch.corner_id : item.corner_id; // הפינה (אם שונתה עכשיו – החדשה)
  let back: string[] = [];                                                 // איפה הקובץ היה (כדי להחזיר אם המסד נכשל)
  if (inDrive(item) && item.drive_file_id) {
    const folder = await cornerFolder(corner);
    if (!folder) { ready?.catch(() => {}); throw new Error('לפינה הזו אין תיקייה בדרייב. בוחרים פינה אחרת'); }
    try { await ready; back = await moveToFolder(item.drive_file_id, folder); }
    catch (e) { throw new Error('לא פורסם: ' + (e as Error).message); }    // לא מפרסמים סרטון שהקהל לא יוכל לראות
  }
  try { await updateItem(item.id, { ...patch, status: 'published' }); notifyPublished(item.id); } // פורסם → התראה לרשומים (השרת שולח רק פעם אחת לכל פריט)
  catch (e) {                                                              // המסד סירב → הקובץ חוזר למקום הפרטי
    if (inDrive(item) && item.drive_file_id && back[0]) await moveToFolder(item.drive_file_id, back[0]).catch(() => {});
    throw e;
  }
}

export async function unpublishItem(item: Item, patch: Partial<Item> = {}, to: 'archived' | 'draft' = 'archived'): Promise<string | null> { // הורדה מהקהילה / החזרה לספרייה
  const ready = inDrive(item) ? driveToken() : null;                       // חלון Google (רק לפריט ישן) – מיד בלחיצה
  await updateItem(item.id, { ...patch, status: to });                     // הקהל מפסיק לראות מיד (גם את הקובץ: המסד מפסיק לתת לו קישור)
  if (!inDrive(item) || !item.drive_file_id) return null;                  // קובץ אצלנו – זהו
  try { await ready; await moveToFolder(item.drive_file_id, to === 'archived' ? ARCHIVE_FOLDER : INBOX_FOLDER); return null; } // הקובץ יוצא מהתיקייה הגלויה
  catch (e) { return 'באפליקציה זה כבר מוסתר, אבל בדרייב הקובץ עדיין בתיקייה הגלויה: ' + (e as Error).message + '. לנסות שוב?'; } // לא שותקים
}

export async function review(item: Item, decision: 'approved' | 'changes', note: string, publishTo: string[] = ['community']) { // אישור / החזרה לתיקון
  const toCommunity = decision === 'approved' && publishTo.includes('community'); // מפרסמים לקהל?
  const ready = toCommunity && inDrive(item) ? driveToken() : null;        // פריט ישן בדרייב: חלון Google מיד, עוד בתוך הלחיצה
  let back: string[] = [];                                                 // איפה הקובץ הישן היה (להחזרה אם המסד נכשל)
  if (ready && item.drive_file_id) {                                       // פריט ישן: קודם הקובץ לתיקיית הקהילה
    const folder = await cornerFolder(item.corner_id);
    if (!folder) { ready.catch(() => {}); throw new Error('לפינה הזו אין תיקייה בדרייב. בוחרים פינה אחרת'); }
    try { await ready; back = await moveToFolder(item.drive_file_id, folder); }
    catch (e) { throw new Error('לא פורסם: ' + (e as Error).message); }    // לא מפרסמים סרטון שהקהל לא יוכל לראות
  }
  const { error } = await supabase.rpc('review_item', {                    // ההחלטה וההערה – פעולה אחת במסד (הכול או כלום)
    p_item: item.id, p_decision: decision, p_note: note, p_publish_to: publishTo,
  });
  if (!error) { if (toCommunity) notifyPublished(item.id); return; }       // נשמר הכול. פורסם לקהילה → התראה לרשומים
  if (ready && item.drive_file_id && back[0]) await moveToFolder(item.drive_file_id, back[0]).catch(() => {}); // המסד סירב → הקובץ חוזר למקום הפרטי
  throw new Error(error.code === 'P0002' || error.code === '42501' ? error.message // כבר טופל / אין הרשאה – ההודעה מהמסד
    : 'לא נשמר (לא ההחלטה ולא ההערה). בדקו שיש אינטרנט ונסו שוב');        // שום דבר לא נשמר חלקית
}

export async function resubmit(item: Item, patch: Partial<Item> = {}) {   // עורך: "תיקנתי – שליחה שוב לאישור"
  await updateItem(item.id, { ...patch, status: 'pending_review' });
}

export async function lastNotes(itemIds: string[]) {                       // ההערה האחרונה של נחמי לכל פריט
  if (!itemIds.length) return {} as Record<string, string>;
  const { data } = await supabase.from('reviews').select('item_id,note,created_at').in('item_id', itemIds).order('created_at', { ascending: false });
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.note && !out[r.item_id]) out[r.item_id] = r.note; // רק האחרונה
  return out;
}

export async function listRequests(status: 'new' | 'handled' | 'spam'): Promise<PublicRequest[]> { // תיבת הבקשות
  const { data, error } = await supabase.from('requests').select('*').eq('status', status).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []) as PublicRequest[];
}

export async function setRequestStatus(id: string, status: 'new' | 'handled' | 'spam') { // סימון "טופל" / "ספאם"
  const uid = await myId();
  const { error } = await supabase.from('requests').update({ status, handled_by: status === 'new' ? null : uid }).eq('id', id);
  if (error) throw new Error('השמירה לא הצליחה');
}

export async function scheduleItems(list: { id: string; at: string | null }[]) { // תזמון כמה פריטים יחד, בלי התראות (at בשעון ישראל; ריק = ביטול)
  const { data, error } = await supabase.rpc('schedule_items', { p_list: list });
  if (error) throw new Error('התזמון לא נשמר. בודקים שיש אינטרנט ומנסים שוב');
  return data as number;                                                   // כמה נשמרו בפועל
}

export async function scheduled(): Promise<Item[]> {                       // מה עומד לעלות לבד, לפי הסדר
  const { data, error } = await supabase.from('items').select(F).not('publish_at', 'is', null).order('publish_at').limit(200);
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function requestToClient(id: string, note: string) {          // בקשה → לקוח (מי שכבר רשום לפי הטלפון – לא נוגעים)
  const { data, error } = await supabase.rpc('request_to_client', { p_request: id, p_note: note });
  if (error) throw new Error(error.code === 'P0002' ? error.message : 'לא נשמר. בודקים שיש אינטרנט ומנסים שוב');
  return data as { num: number | string; name: string; existed: boolean };
}

export async function photoBlob(path: string): Promise<Blob> {             // התמונה עצמה מהבקשה (כדי לפרסם אותה)
  const { data, error } = await supabase.storage.from('request-photos').download(path);
  if (error || !data) throw new Error('לא הצלחנו להביא את התמונה. מנסים שוב בעוד רגע');
  return data;
}

export async function photoUrl(path: string) {                             // קישור זמני (שעה) לתמונה מטופס – רק לצוות
  const { data } = await supabase.storage.from('request-photos').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function stats(days = 30) {                                   // כמה נכנסו + מה הכי נצפה
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10); // מאיזה תאריך
  const { data, error } = await supabase.from('daily_stats').select('day,item_id,opens').gte('day', from);
  if (error) throw error;
  const byDay: Record<string, number> = {}; const byItem: Record<string, number> = {}; // סיכום לפי יום ולפי פריט
  for (const r of data ?? []) {
    if (r.item_id) byItem[r.item_id] = (byItem[r.item_id] ?? 0) + r.opens; // צפייה בפריט
    else byDay[r.day] = (byDay[r.day] ?? 0) + r.opens;                     // פתיחת האפליקציה
  }
  return { byDay, byItem };
}

export interface VisitStats {                                              // אנשים שונים וזמן שהייה (בלי שמות)
  people: { today: number; week: number; weekPrev: number; month: number; all: number }; // כמה אנשים שונים
  avg: { today: number | null; week: number | null; month: number | null }; // ממוצע שניות לביקור
  totalToday: number;                                                      // סך הכול שניות היום
  freq: { once: number; few: number; many: number };                       // נכנסו פעם אחת / 2–4 / 5+
  top: { visits: number; seconds: number | null }[];                       // הכי קבועים
}
export async function visitStats(): Promise<VisitStats> {
  const { data, error } = await supabase.rpc('visit_stats');
  if (error) throw error;
  return data as VisitStats;
}
export function howLong(s: number | null): string {                        // 135 → "2:15 דק׳"
  if (s === null) return '–';
  if (s < 60) return `${s} שנ׳`;
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} דק׳`;
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} שע׳`;
}

export interface Weekly {                                                  // סיכום שבועי לנחמי
  opens: number; opensPrev: number;                                        // כניסות לאפליקציה: השבוע / השבוע שעבר
  newItems: { id: string; title: string; kind: string }[];                 // מה פורסם לקהילה השבוע
  people: number | null; avg: number | null;                               // אנשים שונים וזמן ממוצע השבוע (ריק = לא נטען)
  requests: number;                                                        // כמה בקשות חדשות הגיעו השבוע
  top: { id: string; title: string; views: number }[];                     // הפריטים הכי נצפים השבוע
  from: string; to: string;                                                // תאריכי השבוע (להצגה)
}

function ilDay(offsetDays = 0): string {                                   // תאריך בישראל, לפני X ימים (yyyy-mm-dd)
  const [y, m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - offsetDays)).toISOString().slice(0, 10); // לוח נקי – בלי קפיצת שעון קיץ/חורף
}

export async function weeklySummary(): Promise<Weekly> {                   // מרכז את כל מה שקרה בקהילה בשבוע
  const days = Array.from({ length: 14 }, (_, i) => ilDay(13 - i));         // 14 ימים: 0–6 שבוע שעבר, 7–13 השבוע
  const thisWeek = new Set(days.slice(7)), prevWeek = new Set(days.slice(0, 7)); // חלוקה לשני שבועות
  const since = new Date(Date.now() - 7 * 864e5).toISOString();            // לפני שבוע (לפריטים ולבקשות)

  const [st, it, vs, req] = await Promise.all([                             // הכול יחד, לא אחד אחרי השני
    supabase.from('daily_stats').select('day,item_id,opens').gte('day', days[0]), // כניסות וצפיות ב-14 יום
    supabase.from('items').select('id,title,kind,published_at')             // מה פורסם לקהילה השבוע
      .eq('status', 'published').gte('published_at', since).order('published_at', { ascending: false }),
    visitStats().catch(() => null),                                         // אנשים וזמן (תוספת – לא מפילה את הסיכום)
    supabase.from('requests').select('id', { count: 'exact', head: true }).gte('created_at', since), // כמה בקשות חדשות
  ]);
  if (it.error) throw it.error;
  if (st.error) throw st.error;
  let opens = 0, opensPrev = 0; const views: Record<string, number> = {};  // סיכום
  for (const r of st.data ?? []) {
    if (!r.item_id) { if (thisWeek.has(r.day)) opens += r.opens; else if (prevWeek.has(r.day)) opensPrev += r.opens; } // פתיחת האפליקציה
    else if (thisWeek.has(r.day)) views[r.item_id] = (views[r.item_id] ?? 0) + r.opens; // צפייה בפריט (רק השבוע)
  }

  const topIds = Object.entries(views).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id); // 5 הכי נצפים השבוע
  const names = topIds.length                                              // שמות שלהם (גם אם פורסמו מזמן)
    ? new Map(((await supabase.from('items').select('id,title').in('id', topIds)).data ?? []).map((r) => [r.id, r.title]))
    : new Map();
  const top = topIds.map((id) => ({ id, title: names.get(id) ?? 'פריט', views: views[id] })); // רשימה מוכנה להצגה

  return {
    opens, opensPrev, people: vs?.people?.week ?? null, avg: vs?.avg?.week ?? null,
    newItems: (it.data ?? []).map((r) => ({ id: r.id, title: r.title, kind: r.kind })),
    requests: req.count ?? 0, top, from: days[7], to: days[13],
  };
}

// ---------- צוות: מי בפנים, מה מותר לו, וקישור כניסה בוואטסאפ ----------
export interface Member { email: string; display_name: string; role: 'admin' | 'editor'; can_crm: boolean; joined: boolean; last_seen: string | null } // איש צוות אחד
export const NO_EMAIL = '@team.nechami.app';                               // סיומת ל"מייל" פנימי למי שאין לו מייל (לא נשלח אליו כלום)

export async function team(): Promise<Member[]> {                          // רשימת הצוות (כל איש צוות רואה)
  const { data, error } = await supabase.rpc('team');
  if (error) throw error;
  return (data ?? []) as Member[];
}
export async function saveMember(m: Pick<Member, 'email' | 'display_name' | 'role' | 'can_crm'>, isNew = false) { // הוספה / עדכון (רק נחמי – המסד בודק)
  const row = { ...m, email: m.email.trim().toLowerCase() };               // מייל תמיד באותיות קטנות
  const { data, error } = isNew
    ? await supabase.from('staff_invites').insert(row).select('email')     // חדש: לא דורסים מישהו שכבר קיים
    : await supabase.from('staff_invites').update(row).eq('email', row.email).select('email'); // קיים: רק מעדכנים
  if (!error && !data?.length) throw new Error('השמירה לא הצליחה – רק נחמי יכולה לשנות את הצוות'); // חסום = לא נשמר כלום (בלי שגיאה)
  if (error?.code === '23505') throw new Error('כבר יש בצוות מישהו עם המייל הזה. מחפשים אותו ברשימה ולוחצים "עריכה"');
  if (error) throw new Error('השמירה לא הצליחה' + (error.code === '42501' ? ' – רק נחמי יכולה לשנות את הצוות' : ''));
}
export async function removeMember(email: string) {                        // הסרה מהצוות (מאבד גישה מיד)
  const { data, error } = await supabase.from('staff_invites').delete().eq('email', email).select('email'); // מחזיר מה נמחק בפועל
  if (error || !data?.length) throw new Error('ההסרה לא הצליחה – רק נחמי יכולה לשנות את הצוות'); // אין הרשאה = לא נמחק כלום
}
export function newTeamEmail() {                                           // "מייל" פנימי חדש למי שנכנס רק בוואטסאפ
  return 'm' + crypto.randomUUID().slice(0, 8) + NO_EMAIL;
}
export async function loginLink(email: string): Promise<{ link: string; name: string }> { // קישור כניסה חד-פעמי (נוצר בשרת)
  const back = location.origin + location.pathname;                        // חוזר לאותה אפליקציה שממנה ביקשו
  const { data, error } = await supabase.functions.invoke('staff-link', { body: { email, back } });
  if (error) {                                                             // השרת סירב – מציגים את הסיבה שלו
    const why = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(why?.error ?? 'לא הצלחנו ליצור קישור');
  }
  return data;
}
