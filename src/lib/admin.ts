// פעולות הצוות (נחמי ועורכים). המסד עצמו בודק הרשאות – גם אם מישהו ינסה לעקוף את המסך, הוא ייחסם.
import { supabase } from './supabase';                                     // החיבור למסד
import type { Item, ItemStatus, PublicRequest } from './types';            // תיאורי נתונים

const F = 'id,corner_id,title,kind,body,url,drive_file_id,mime,thumb_path,status,source,created_by,published_at,created_at,updated_at,expires_at,published_to,advertiser_id,size_bytes,duration_s'; // שדות פריט

export async function listItems(o: { status?: ItemStatus[]; mine?: string; q?: string; limit?: number } = {}): Promise<Item[]> { // רשימת פריטים לספרייה
  let r = supabase.from('items').select(F).order('updated_at', { ascending: false }).limit(o.limit ?? 200); // החדשים קודם
  if (o.status?.length) r = r.in('status', o.status);                     // סינון לפי שלב
  if (o.mine) r = r.eq('created_by', o.mine);                             // רק מה שאני שלחתי
  if (o.q && o.q.trim().length >= 2) r = r.ilike('title', `%${o.q.trim().replace(/[%_]/g, '')}%`); // חיפוש בשם
  const { data, error } = await r;
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function updateItem(id: string, patch: Partial<Item>) {      // שינוי פריט (שם, פינה, תאריך סיום, שלב)
  const { error } = await supabase.from('items').update(patch).eq('id', id);
  if (error) throw new Error('השמירה לא הצליחה' + (error.code === '42501' ? ' – אין הרשאה' : ''));
}

export async function createItem(it: Partial<Item>) {                      // פריט חדש (אחרי העלאה)
  const { data: u } = await supabase.auth.getUser();                       // מי מעלה
  const { error } = await supabase.from('items').insert({ ...it, created_by: u.user?.id });
  if (error) throw new Error(error.code === '23505' ? 'כבר יש פריט בשם הזה בפינה הזו' : 'השמירה לא הצליחה');
}

export async function review(item: Item, decision: 'approved' | 'changes', note: string, publishTo: string[] = ['community']) { // אישור / החזרה לתיקון
  const { data: u } = await supabase.auth.getUser();                       // מי מאשרת
  const ins = await supabase.from('reviews').insert({ item_id: item.id, author: u.user?.id, decision, note: note.trim() || null }); // נשמר בהיסטוריה
  if (ins.error) throw new Error('השמירה לא הצליחה');
  await updateItem(item.id, decision === 'approved'                       // ומעדכנים את הפריט:
    ? { status: 'published', published_to: publishTo }                    //   אושר → מתפרסם
    : { status: 'changes_requested' });                                    //   הוחזר → חוזר לעורך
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
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('requests').update({ status, handled_by: status === 'new' ? null : u.user?.id }).eq('id', id);
  if (error) throw new Error('השמירה לא הצליחה');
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
