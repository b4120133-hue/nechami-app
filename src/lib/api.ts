// כל הקריאות למסד במקום אחד. מסך לא מדבר עם המסד ישירות – רק דרך הפונקציות כאן.
import { hasStoredSession, supabase } from './supabase';                   // החיבור למסד (נטען רק כשצריך)
import { HOME_URLS, ITEM_FIELDS, NEW_LIMIT, getJson, restUrl, rpcBeacon } from './rest'; // קריאות קלות לקהל (בלי ספריית Supabase)
import { onOwnDomain } from '../config';                                    // האם נפתחנו מהכתובת שלנו
import type { Corner, Item } from './types';                               // תיאורי הנתונים
import type { RequestKind, Values } from './forms';                         // סוגי הטפסים

const anon = () => !hasStoredSession();                                    // קהל (לא מחובר)? → קריאה ישירה וקלה. צוות → דרך Supabase עם ההרשאות שלו

export async function getCorners(): Promise<Corner[]> {                    // כל הפינות הגלויות
  if (anon()) return getJson<Corner[]>(HOME_URLS.corners);                 // קהל: אותה כתובת ש-index.html כבר התחיל להביא
  const { data, error } = await supabase.from('corners').select('*').order('sort'); // לפי הסדר שנקבע
  if (error) throw error;                                                  // שגיאה – למעלה למסך
  return (data ?? []) as Corner[];                                         // רשימה (או ריקה)
}

const live = () => `expires_at.is.null,expires_at.gt."${new Date().toISOString()}"`; // בלי פרסומים שתאריך הסיום שלהם עבר (גם במצב "כמו הקהל")

export const NEW_HOURS = 24;                                               // כמה זמן פריט נשאר ב"חדש" (אחר כך – רק בפינה שלו)
const recent = (list: Item[]) => list.filter((it) => !it.published_at || Date.now() - Date.parse(it.published_at) < NEW_HOURS * 3_600_000); // רק מה שעלה ביממה האחרונה

export async function getNewItems(limit = NEW_LIMIT): Promise<Item[]> {            // "חדש" – מה שעלה ב-24 השעות האחרונות
  if (anon()) return recent(await getJson<Item[]>(limit === NEW_LIMIT ? HOME_URLS.fresh // קהל: המסד כבר מסתיר מה שפג תוקפו (RLS)
    : restUrl('items', { select: ITEM_FIELDS, status: 'eq.published', off_new: 'is.false', order: 'published_at.desc', limit: String(limit) })));
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('status', 'published').eq('off_new', false).or(live())            // רק מפורסמים ובתוקף, בלי מה שהורד מ"חדש"
    .order('published_at', { ascending: false })                           // החדש קודם
    .limit(limit);                                                         // כמות מוגבלת = מהיר
  if (error) throw error;
  return recent((data ?? []) as Item[]);                                   // רק היממה האחרונה
}

export async function getVideos(limit = 40): Promise<Item[]> {             // הסרטונים האחרונים – מהם בוחרים את "סרטון היום"
  if (anon()) return getJson<Item[]>(restUrl('items', {                    // קהל: קריאה ישירה (המסד מסתיר מה שפג תוקפו)
    select: ITEM_FIELDS, status: 'eq.published', kind: 'eq.video',         // רק סרטונים מפורסמים
    order: 'published_at.desc', limit: String(limit),                      // החדשים, כמות מוגבלת
  }));
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('status', 'published').eq('kind', 'video').or(live())              // צוות: רק מפורסמים ובתוקף
    .order('published_at', { ascending: false }).limit(limit);             // החדשים
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getCoupons(): Promise<Item[]> {                        // קופונים פעילים: מה שנגמר קודם – ראשון (בלי תאריך – בסוף)
  const { data, error } = anon()
    ? { data: await getJson<Item[]>(restUrl('items', { select: ITEM_FIELDS, status: 'eq.published', coupon_code: 'not.is.null', order: 'expires_at.asc.nullslast,published_at.desc', limit: '100' })), error: null }
    : await supabase.from('items').select(ITEM_FIELDS).eq('status', 'published').not('coupon_code', 'is', null).or(live())
      .order('expires_at', { ascending: true, nullsFirst: false }).order('published_at', { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getCornerItems(cornerIds: string[], page = 0, size = 24): Promise<Item[]> { // פריטים של הפינות שנשלחו, בעמודים
  const from = page * size;                                                // מאיזה פריט להתחיל
  if (anon()) return getJson<Item[]>(restUrl('items', {                    // קהל: קריאה ישירה
    select: ITEM_FIELDS, corner_id: `in.(${cornerIds.join(',')})`, status: 'eq.published', // הפינה הזו, רק מפורסמים (ובתוקף – לפי המסד)
    order: 'pinned.desc,published_at.desc', offset: String(from), limit: String(size), // נעוץ ראשון, אחריו החדש; עמוד אחד
  }));
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .in('corner_id', cornerIds).eq('status', 'published').or(live())        // הפינה הזו, רק מפורסמים ובתוקף
    .order('pinned', { ascending: false })                                 // הנעוץ (כללים / תבנית) ראשון
    .order('published_at', { ascending: false })                           // החדש קודם
    .range(from, from + size - 1);                                         // עמוד אחד בכל פעם (לא הכול)
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getItem(id: string): Promise<Item | null> {           // פריט אחד לפי מזהה
  if (anon()) return (await getJson<Item[]>(restUrl('items', { select: ITEM_FIELDS, id: `eq.${id}`, limit: '1' })))[0] ?? null; // קהל: אחד או כלום
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS).eq('id', id).maybeSingle(); // אחד או כלום
  if (error) throw error;
  return (data as Item | null) ?? null;
}

export async function getItemsByIds(ids: string[]): Promise<Item[]> {        // פריטים לפי מזהים ("השמורים שלי") – רק מה שבקהילה
  const ok = ids.filter((i) => /^[0-9a-f-]{36}$/.test(i)).slice(0, 100);   // 100 האחרונים
  if (!ok.length) return [];
  if (anon()) return getJson<Item[]>(restUrl('items', { select: ITEM_FIELDS, id: `in.(${ok.join(',')})`, status: 'eq.published' })); // קהל
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS).in('id', ok).eq('status', 'published').or(live()); // צוות
  if (error) throw error;
  return (data ?? []) as Item[];
}

const STOP = new Set(['של', 'איך', 'את', 'על', 'מה', 'עם', 'יש', 'זה', 'לא', 'גם', 'או', 'כל', 'אני', 'רוצה', 'צריך', 'למה', 'איפה']); // מילים שלא מחפשים לפיהן

export function searchWords(q: string): string[] {                         // מילות החיפוש: כל מילה בנפרד, גם בלי אות-שימוש בהתחלה (הכסף → כסף)
  const words = q.replace(/[%_*,()."'׳״:]/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !STOP.has(w)); // מנקה סימנים שמפריעים לחיפוש
  const out = new Set<string>();
  for (const w of words) { out.add(w); if (w.length >= 4 && /^[והלבמשכ]/.test(w)) out.add(w.slice(1)); } // וגם בלי ו/ה/ל/ב/מ/ש/כ בהתחלה
  return [...out].slice(0, 8);                                             // עד 8 מילים
}

export function rankResults(items: Item[], words: string[]): Item[] {      // מי שמתאים ליותר מילים – ראשון (בשם שווה יותר מבטקסט)
  const score = (it: Item) => words.reduce((n, w) => n + (it.title.includes(w) ? 3 : 0) + ((it.body ?? '').includes(w) ? 1 : 0), 0);
  return items.map((it) => [it, score(it)] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([it]) => it).slice(0, 40);
}

export async function searchItems(q: string): Promise<Item[]> {             // חיפוש בכל הפינות: כל מילה בנפרד, בשם ובטקסט
  if (q.trim().length < 2) return [];                                      // קצר מדי – לא מחפשים
  const words = searchWords(q); if (!words.length) return [];
  const any = `(${words.flatMap((w) => [`title.ilike.*${w}*`, `body.ilike.*${w}*`]).join(',')})`; // מספיק שמילה אחת מופיעה – והדירוג מסדר
  if (anon()) return rankResults(await getJson<Item[]>(restUrl('items', {  // קהל: קריאה ישירה
    select: ITEM_FIELDS, status: 'eq.published', or: any,                  // רק מפורסמים (ובתוקף – לפי המסד)
    order: 'published_at.desc', limit: '120',                              // מביאים יותר, ומדרגים כאן
  })), words);
  const { data, error } = await supabase.from('items').select(ITEM_FIELDS)
    .eq('status', 'published').or(`and(or(${live()}),or${any})`)          // מפורסמים, בתוקף, ומתאימים למילה אחת לפחות
    .order('published_at', { ascending: false }).limit(120);
  if (error) throw error;
  return rankResults((data ?? []) as Item[], words);
}

export async function sendRequest(r: {                                      // שליחת טופס מהקהל (כל סוג)
  kind: RequestKind; name: string; phone: string; data: Values; photo?: Blob | null;
}): Promise<void> {
  let photo_path: string | null = null;                                     // איפה נשמרה התמונה (אם יש)
  if (r.photo) {                                                            // יש תמונה → קודם בודקים שהבקשה תעבור, ורק אז מעלים
    const chk = await supabase.rpc('request_check', { p_phone: r.phone, p_kind: r.kind }); // נשלח כבר? יותר מדי? (שלא תישאר תמונה יתומה)
    if (chk.data) throw new Error(chk.data as string);                      // המסד אמר שלא יעבור → לא מעלים בכלל
    photo_path = `req/${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })}/${crypto.randomUUID()}.jpg`; // שם ייחודי לפי התאריך בישראל
    const up = await supabase.storage.from('request-photos').upload(photo_path, r.photo, { contentType: 'image/jpeg' }); // לאחסון הסגור
    if (up.error) throw new Error('העלאת התמונה לא הצליחה. נסו שוב');       // נכשל → לא שולחים חצי בקשה
  }
  const { error } = await supabase.from('requests').insert({                // שומרים את הבקשה (הקהל לא יכול לקרוא אותה)
    kind: r.kind, name: r.name.trim(), phone: r.phone.replace(/[^\d+]/g, ''), data: r.data, photo_path,
  });
  if (error) throw new Error(/יותר מדי|כבר נשלחה/.test(error.message) ? error.message : 'השליחה לא הצליחה – בדקו את מספר הטלפון ונסו שוב'); // הודעה ברורה (גם "כבר נשלחה")
}

export const REAL_HOST = () => location.hostname === 'b4120133-hue.github.io' || onOwnDomain(); // האתר האמיתי – הכתובת הרגילה או הכתובת שלנו (לא מחשב / אתר בדיקה)
export const countable = () => REAL_HOST() && !hasStoredSession(); // סופרים רק קהל, ורק באתר האמיתי (לא צוות, לא אתר הבדיקה)

const seen = new Set<string>();                                             // מה כבר נספר בביקור הזה
export function track(itemId?: string) {                                    // "נכנסו לאפליקציה" / "צפו בפריט"
  if (!countable()) return;                                                 // צוות / אתר בדיקה – לא נספרים
  const key = itemId ?? 'open';                                             // מה סופרים
  try { if (sessionStorage.getItem('nm2:t:' + key)) return; sessionStorage.setItem('nm2:t:' + key, '1'); } // פעם אחת לביקור
  catch { if (seen.has(key)) return; seen.add(key); }                       // (אם הזיכרון חסום – בזיכרון הדף)
  rpcBeacon('track', itemId ? { p_item: itemId } : {});                     // שולחים ולא מחכים – בלי לטעון את ספריית Supabase
}
