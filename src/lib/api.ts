// כל הקריאות למסד במקום אחד. מסך לא מדבר עם המסד ישירות – רק דרך הפונקציות כאן.
import { supabase } from './supabase';                                     // החיבור למסד
import type { AdRequest, Corner, Item } from './types';                    // תיאורי הנתונים

const ITEM_FIELDS = 'id,corner_id,advertiser_id,title,kind,body,url,drive_file_id,mime,size_bytes,duration_s,thumb_path,status,source,created_by,published_at,created_at,updated_at'; // רק השדות שצריך (בלי אינדקס החיפוש)

export async function getCorners(): Promise<Corner[]> {                    // כל הפינות הגלויות
  const { data, error } = await supabase.from('corners').select('*').order('sort'); // לפי הסדר שנקבע
  if (error) throw error;                                                  // שגיאה – למעלה למסך
  return (data ?? []) as Corner[];                                         // רשימה (או ריקה)
}

export async function getNewItems(limit = 12): Promise<Item[]> {            // "חדש השבוע" – הכי חדשים
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('status', 'published')                                             // רק מפורסמים
    .order('published_at', { ascending: false })                           // החדש קודם
    .limit(limit);                                                         // כמות מוגבלת = מהיר
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getCornerItems(cornerId: string, page = 0, size = 24): Promise<Item[]> { // פריטים של פינה, בעמודים
  const from = page * size;                                                // מאיזה פריט להתחיל
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('corner_id', cornerId).eq('status', 'published')                   // הפינה הזו, רק מפורסמים
    .order('published_at', { ascending: false })                           // החדש קודם
    .range(from, from + size - 1);                                         // עמוד אחד בכל פעם (לא הכול)
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getItem(id: string): Promise<Item | null> {           // פריט אחד לפי מזהה
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS).eq('id', id).maybeSingle(); // אחד או כלום
  if (error) throw error;
  return (data as Item | null) ?? null;
}

export async function searchItems(q: string): Promise<Item[]> {             // חיפוש בכל הפינות
  const term = q.trim();                                                   // מנקה רווחים
  if (term.length < 2) return [];                                          // מילה קצרה מדי – לא מחפשים
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('status', 'published')                                             // רק מפורסמים
    .ilike('title', `%${term.replace(/[%_]/g, '')}%`)                      // הכותרת מכילה את מה שהוקלד
    .order('published_at', { ascending: false }).limit(40);                // עד 40 תוצאות
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function sendAdRequest(req: AdRequest): Promise<void> {        // שליחת בקשת פרסום מהקהל
  const { error } = await supabase.from('ad_requests').insert(req);         // נשמר במסד (הקהל לא יכול לקרוא)
  if (error) throw new Error('השליחה לא הצליחה – בדקו את מספר הטלפון ונסו שוב'); // הודעה ברורה
}
