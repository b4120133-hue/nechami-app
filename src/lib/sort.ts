// סרטונים למיון (בקשה 16.12): יודי מעלה הרבה סרטונים של נחמית, נחמי ממיינת אחד-אחד – לפינה או לזבל.
// כל סרטון כזה הוא פריט רגיל: טיוטה, בלי פינה, source = 'sort'. "לזבל" = הוסר (נשאר בספרייה תחת "הוסר", לא נמחק).
import { supabase } from './supabase';                                     // החיבור למסד
import { createItem, publishItem, titleTaken, updateItem } from './admin'; // יצירה / פרסום / שינוי
import { makeThumb, removeMedia, uploadMedia, uploadThumb } from './storage'; // העלאה לאחסון
import type { Item } from './types';

const F = 'id,corner_id,title,kind,body,url,drive_file_id,storage_path,mime,thumb_path,status,source,created_by,published_at,created_at,updated_at,expires_at,published_to,advertiser_id,size_bytes,duration_s,allow_download,publish_at,publish_quiet,pinned'; // שדות פריט
const waiting = () => supabase.from('items').select(F).eq('source', 'sort').is('corner_id', null).eq('status', 'draft'); // מה שמחכה למיון

export async function sortCount(): Promise<number> {                       // כמה מחכים (למספר בתפריט)
  const { count } = await supabase.from('items').select('id', { count: 'exact', head: true }).eq('source', 'sort').is('corner_id', null).eq('status', 'draft');
  return count ?? 0;
}

export async function nextToSort(skip: string[] = []): Promise<Item | null> { // הבא בתור (הישן קודם); skip = מה שדילגו עליו עכשיו
  let r = waiting().order('created_at', { ascending: true }).limit(1);
  if (skip.length) r = r.not('id', 'in', `(${skip.join(',')})`);
  const { data, error } = await r;
  if (error) throw new Error('לא הצלחנו לטעון. בודקים שיש אינטרנט ומנסים שוב');
  return (data?.[0] as Item | undefined) ?? null;
}

export async function listToSort(): Promise<Item[]> {                      // כל מה שמחכה למיון – לרשת של תמונות קטנות (בקשת יודי 28.12)
  const { data, error } = await waiting().order('created_at', { ascending: false }).limit(200); // החדשים ראשונים, עד 200
  if (error) throw new Error('לא הצלחנו לטעון. בודקים שיש אינטרנט ומנסים שוב'); // הודעה פשוטה
  return (data as Item[] | null) ?? [];                                      // הרשימה (או ריקה)
}

export async function alreadyUp(size: number): Promise<boolean> {        // הקובץ הזה כבר הועלה פעם? לפי הגודל המדויק בבתים (השם משתנה במיון, הגודל לא)
  const { data } = await supabase.from('items').select('id').eq('source', 'sort').eq('size_bytes', size).limit(1);
  return !!data?.length;
}

export async function upForSort(file: File, onPct: (p: number) => void) {  // מעלה סרטון אחד למיון
  let path: string | null = null;                                          // הקובץ שעלה (אם המסד ייכשל – נמחק)
  try {
    const thumb = makeThumb(file);                                         // תמונה ממוזערת – במקביל
    path = await uploadMedia(file, (p) => onPct(p * 0.95));               // לאחסון
    const t = await thumb; const tp = t ? await uploadThumb(t) : null;      // התמונה
    await createItem({ title: file.name, kind: file.type.startsWith('image/') ? 'image' : 'video', corner_id: null, status: 'draft', source: 'sort',
      storage_path: path, thumb_path: tp, mime: file.type || null, size_bytes: file.size, published_to: [] }); // טיוטה בלי פינה = למיון
    path = null; onPct(1);
  } catch (e) {
    if (path) removeMedia(path).catch(() => {});                           // עלה ולא נשמר → לא משאירים קובץ יתום
    throw e;
  }
}

export async function sortTo(item: Item, cornerId: string, title: string, publish: boolean) { // לפינה (ובחירה: גם לפרסם עכשיו)
  const t = title.trim(); if (!t) throw new Error('צריך שם לסרטון');
  if (await titleTaken(t, cornerId, item.id)) throw new Error('כבר יש בפינה הזו פריט בשם הזה. משנים קצת את השם');
  const patch: Partial<Item> = { corner_id: cornerId, title: t };
  if (publish) await publishItem(item, patch); else await updateItem(item.id, patch); // עולה לקהילה, או נשמר בספרייה בפינה
}

export const toTrash = (item: Item) => updateItem(item.id, { status: 'archived' }); // לזבל (נשאר בספרייה תחת "הוסר" – אפשר להחזיר)
