// השלמת הלקוחות החסרים: מהאפליקציה הישנה שבטלפון הזה, או מקובץ גיבוי. רק מוסיף מה שחסר – לא דורס ולא מוחק כלום.
import { supabase } from './supabase';                            // המסד (בודק הרשאה בעצמו)

type Doc = Record<string, unknown>;                               // לקוח / הזמנה
export type Old = { customers: Doc[]; orders: Doc[]; settings: Doc[] }; // מה שנמצא
const COLS = ['customers', 'orders', 'settings'] as const;
const STARTED = 'nm2:crmStarted';                                 // ההעברה התחילה כאן ועוד לא הסתיימה (נקטעה) → מותר להמשיך
const OLD_DB = 'nechami-crm', MIGRATED = 'crm_sb_migrated';       // אותם שמות כמו ב-crm/bridge.ts
const real = (a: unknown): Doc[] => (Array.isArray(a) ? a : []).filter((x) => x?.id && String(x.id).length <= 80 && !String(x.id).startsWith('demo_')); // בלי דוגמאות

async function readPhone(): Promise<{ old: Old; whole: boolean }> { // קורא את מה שהאפליקציה הישנה שמרה בטלפון
  const old: Old = { customers: [], orders: [], settings: [] };
  let whole = true;                                               // הכול נקרא?
  const db = await new Promise<IDBDatabase | null>((ok) => {
    const r = indexedDB.open(OLD_DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
  });
  if (!db) whole = false;
  for (const c of COLS) {
    let v: unknown;
    if (db) v = await new Promise((ok) => { const t = db.transaction('kv').objectStore('kv').get('crm_' + c); t.onsuccess = () => ok(t.result); t.onerror = () => { whole = false; ok(null); }; });
    if (!Array.isArray(v)) try { v = JSON.parse(localStorage.getItem('crm_' + c) || 'null'); } catch { whole = false; } // גרסה ישנה יותר
    old[c] = real(v);
  }
  db?.close();
  return { old, whole };
}

export async function missing(): Promise<{ kind: 'phone'; old: Old; whole: boolean } | { kind: 'file' } | null> { // מה חסר?
  const { count, error } = await supabase.from('crm_docs').select('id', { count: 'exact', head: true }).eq('col', 'customers'); // יש כבר לקוחות במסד?
  if (error || (count !== 0 && !localStorage.getItem(STARTED))) return null; // כבר הועברו פעם אחת → לא שואלים יותר אף אחד, ולא קוראים מהטלפון
  if (!localStorage.getItem(MIGRATED)) {                          // מהטלפון הזה עוד לא הועלה
    const { old, whole } = await readPhone();
    if (old.customers.length || old.orders.length) return { kind: 'phone', old, whole };
  }
  return { kind: 'file' };                                        // אין בטלפון → מבקשים גיבוי
}

export async function readBackup(f: File): Promise<Old> {         // קובץ "גיבוי-לקוחות"
  let d: { customers?: unknown; orders?: unknown } | null = null;
  try { d = JSON.parse(await f.text()); } catch { /* לא קובץ גיבוי */ }
  if (!Array.isArray(d?.customers) || !Array.isArray(d?.orders)) throw new Error('זה לא קובץ הגיבוי של הלקוחות. השם שלו מתחיל ב"גיבוי-לקוחות"');
  const old = { customers: real(d.customers), orders: real(d.orders), settings: [] };
  if (!old.customers.length && !old.orders.length) throw new Error('הגיבוי הזה ריק');
  return old;
}

export async function addMissing(old: Old): Promise<number> {     // מוסיף; מחזיר כמה לקוחות חדשים נוספו
  let added = 0;
  localStorage.setItem(STARTED, '1');                             // אם ייקטע באמצע – אפשר יהיה להמשיך
  for (const col of COLS) {                                       // קודם לקוחות, אחר כך ההזמנות שלהם
    const rows = old[col].map(({ id, ...doc }) => ({ col, id: String(id), doc }));
    for (let i = 0; i < rows.length; i += 200) {                  // במנות
      const { data, error } = await supabase.from('crm_docs').upsert(rows.slice(i, i + 200), { onConflict: 'col,id', ignoreDuplicates: true }).select('id'); // קיים → מדלגים
      if (error) throw new Error('ההעברה נעצרה באמצע. שום דבר לא נמחק – בודקים שיש אינטרנט ולוחצים שוב');
      if (col === 'customers') added += data?.length ?? 0;
    }
  }
  localStorage.removeItem(STARTED);                               // הכול הגיע
  return added;
}
export const markPhoneDone = () => localStorage.setItem(MIGRATED, new Date().toISOString()); // מהטלפון הזה – הושלם
