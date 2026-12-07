// כל הקריאות למסד במקום אחד. מסך לא מדבר עם המסד ישירות – רק דרך הפונקציות כאן.
import { supabase } from './supabase';                                     // החיבור למסד
import type { Corner, Item } from './types';                               // תיאורי הנתונים
import type { RequestKind, Values } from './forms';                         // סוגי הטפסים

const ITEM_FIELDS = 'id,corner_id,advertiser_id,title,kind,body,url,drive_file_id,mime,size_bytes,duration_s,thumb_path,status,source,created_by,published_at,created_at,updated_at,expires_at,published_to'; // רק השדות שצריך (בלי אינדקס החיפוש)

export async function getCorners(): Promise<Corner[]> {                    // כל הפינות הגלויות
  const { data, error } = await supabase.from('corners').select('*').order('sort'); // לפי הסדר שנקבע
  if (error) throw error;                                                  // שגיאה – למעלה למסך
  return (data ?? []) as Corner[];                                         // רשימה (או ריקה)
}

const live = () => `expires_at.is.null,expires_at.gt."${new Date().toISOString()}"`; // בלי פרסומים שתאריך הסיום שלהם עבר (גם במצב "כמו הקהל")

export async function getNewItems(limit = 12): Promise<Item[]> {            // "חדש השבוע" – הכי חדשים
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('status', 'published').or(live())                                  // רק מפורסמים ובתוקף
    .order('published_at', { ascending: false })                           // החדש קודם
    .limit(limit);                                                         // כמות מוגבלת = מהיר
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getCornerItems(cornerId: string, page = 0, size = 24): Promise<Item[]> { // פריטים של פינה, בעמודים
  const from = page * size;                                                // מאיזה פריט להתחיל
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('corner_id', cornerId).eq('status', 'published').or(live())        // הפינה הזו, רק מפורסמים ובתוקף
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
    .eq('status', 'published').or(live())                                  // רק מפורסמים ובתוקף
    .ilike('title', `%${term.replace(/[%_]/g, '')}%`)                      // הכותרת מכילה את מה שהוקלד
    .order('published_at', { ascending: false }).limit(40);                // עד 40 תוצאות
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function sendRequest(r: {                                      // שליחת טופס מהקהל (כל סוג)
  kind: RequestKind; name: string; phone: string; data: Values; photo?: Blob | null;
}): Promise<void> {
  let photo_path: string | null = null;                                     // איפה נשמרה התמונה (אם יש)
  if (r.photo) {                                                            // יש תמונה → קודם מעלים אותה
    photo_path = `req/${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })}/${crypto.randomUUID()}.jpg`; // שם ייחודי לפי התאריך בישראל
    const up = await supabase.storage.from('request-photos').upload(photo_path, r.photo, { contentType: 'image/jpeg' }); // לאחסון הסגור
    if (up.error) throw new Error('העלאת התמונה לא הצליחה. נסו שוב');       // נכשל → לא שולחים חצי בקשה
  }
  const { error } = await supabase.from('requests').insert({                // שומרים את הבקשה (הקהל לא יכול לקרוא אותה)
    kind: r.kind, name: r.name.trim(), phone: r.phone.replace(/[^\d+]/g, ''), data: r.data, photo_path,
  });
  if (error) throw new Error(error.message.includes('יותר מדי') ? error.message : 'השליחה לא הצליחה – בדקו את מספר הטלפון ונסו שוב'); // הודעה ברורה
}

const seen = new Set<string>();                                             // מה כבר נספר בביקור הזה
function staffSignedIn(): boolean {                                         // רק צוות מתחבר, אז "מחובר" = צוות
  try { return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token')); } // החיבור של Supabase שמור כאן
  catch { return false; }                                                   // זיכרון חסום – סופרים כרגיל
}

export function track(itemId?: string) {                                    // "נכנסו לאפליקציה" / "צפו בפריט"
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return; // בדיקות במחשב – לא נספרות
  if (staffSignedIn()) return;                                              // נחמי/יודי/עורכים – לא נספרים כקהל
  const key = itemId ?? 'open';                                             // מה סופרים
  try { if (sessionStorage.getItem('nm2:t:' + key)) return; sessionStorage.setItem('nm2:t:' + key, '1'); } // פעם אחת לביקור
  catch { if (seen.has(key)) return; seen.add(key); }                       // (אם הזיכרון חסום – בזיכרון הדף)
  supabase.rpc('track', itemId ? { p_item: itemId } : {}).then(() => {}, () => {}); // שולחים ולא מחכים – לא מאט כלום
}
