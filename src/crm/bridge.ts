// הגשר בין אפליקציית הלקוחות של יודי לבין המסד (Supabase).
// האפליקציה שלו כבר יודעת לעבוד מול "מסד" עם collection/doc/onSnapshot – כאן אנחנו נותנים לה אחד כזה, שמאחוריו Supabase.
// כך הקוד שלו (כל החישובים, החובות, הדוחות) לא משתנה בכלל, והנתונים משותפים לכל המכשירים במקום להיות תקועים בטלפון אחד.
import { supabase } from '../lib/supabase';                                // אותו חיבור ואותה התחברות כמו באפליקציה הראשית

type Col = 'customers' | 'orders' | 'settings';                            // שלושת סוגי המסמכים שלו
type Doc = Record<string, unknown>;                                        // מסמך = אובייקט JSON
type Snap = { id: string; data: () => Doc }[];                             // הצורה שהאפליקציה שלו מצפה לה
const COLS: Col[] = ['customers', 'orders', 'settings'];
const CACHE_DB = 'nechami-crm-sb';                                         // עותק מקומי של מה שבמסד (פתיחה מיידית, גם בלי קליטה)
const OLD_DB = 'nechami-crm';                                              // איפה האפליקציה הישנה שמרה בטלפון
const MIGRATED = 'crm_sb_migrated';                                        // סימן: הנתונים הישנים מהטלפון כבר עלו

// ---------- זיכרון מקומי (IndexedDB) ----------
function openDb(name: string): Promise<IDBDatabase> {                      // פותח מאגר מקומי (ויוצר אם אין)
  return new Promise((ok, fail) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
}
async function kvGet<T>(name: string, key: string): Promise<T | undefined> { // קריאה
  const d = await openDb(name);
  return new Promise((ok, fail) => { const t = d.transaction('kv').objectStore('kv').get(key); t.onsuccess = () => ok(t.result as T); t.onerror = () => fail(t.error); });
}
async function kvSet(name: string, key: string, v: unknown) {              // כתיבה
  const d = await openDb(name);
  return new Promise<void>((ok, fail) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, key); tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); });
}

// ---------- מסך "צריך להתחבר" (כשאין גישה) ----------
function block(msg: string, withLogin: boolean) {                          // מכסה את כל המסך בהודעה ברורה
  try { indexedDB.deleteDatabase(CACHE_DB); } catch { /* אין */ }          // אין גישה → לא משאירים עותק של הלקוחות בטלפון
  const el = document.createElement('div');
  el.setAttribute('style', 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:24px;background:#1c0a33;color:#f6f0e4;font:500 18px Heebo,sans-serif;text-align:center');
  el.innerHTML = `<div><p style="margin:0 0 18px">${msg}</p>${withLogin
    ? '<a href="../#/login" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#c9a24a;color:#1c0a33;font-weight:800;text-decoration:none">כניסת צוות</a>'
    : '<a href="../#/" style="color:#f3dc92">חזרה לאפליקציה</a>'}</div>`;
  document.body.appendChild(el);
}

// ---------- המסד שהאפליקציה של יודי מקבלת ----------
const cache: Record<Col, Map<string, Doc>> = { customers: new Map(), orders: new Map(), settings: new Map() }; // מה שידוע לנו
const listeners: Record<Col, ((s: Snap) => void)[]> = { customers: [], orders: [], settings: [] };
let ready = false;                                                         // האם כבר יש נתונים להציג

function emit(col: Col) {                                                  // מודיעים לאפליקציה: "זה המצב העדכני"
  const snap: Snap = [...cache[col]].map(([id, doc]) => ({ id, data: () => doc }));
  listeners[col].forEach((cb) => cb(snap));
}
function emitAll() { COLS.forEach(emit); }

async function saveCache() {                                               // שומרים עותק בטלפון
  try { await kvSet(CACHE_DB, 'all', Object.fromEntries(COLS.map((c) => [c, [...cache[c]]]))); } catch { /* לא קריטי */ }
}

async function loadAll() {                                                 // מביאים הכול מהמסד (בדפים של 1000)
  const fresh: Record<Col, Map<string, Doc>> = { customers: new Map(), orders: new Map(), settings: new Map() };
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('crm_docs').select('col,id,doc').order('col').order('id').range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) fresh[r.col as Col]?.set(r.id, r.doc as Doc);
    if (!data || data.length < 1000) break;                                // הדף האחרון
  }
  COLS.forEach((c) => { cache[c] = fresh[c]; });
  ready = true; emitAll(); void saveCache();
}

async function put(col: Col, id: string, doc: Doc) {                       // שמירה של מסמך אחד
  const { error } = await supabase.from('crm_docs').upsert({ col, id, doc });
  if (error) throw new Error('השמירה לא הצליחה');
  cache[col].set(id, doc); emit(col); void saveCache();
}

const db = {
  collection(col: Col) {
    return {
      onSnapshot(cb: (s: Snap) => void) {                                  // האפליקציה נרשמת לעדכונים
        listeners[col].push(cb);
        if (ready) emit(col);                                              // כבר יש נתונים → מיד
        return () => { listeners[col] = listeners[col].filter((x) => x !== cb); };
      },
      doc(id: string) {
        return {
          set: (data: Doc) => put(col, id, JSON.parse(JSON.stringify(data))), // שמירה (עותק נקי)
          async delete() {                                                 // מחיקה
            const { error } = await supabase.from('crm_docs').delete().eq('col', col).eq('id', id);
            if (error) throw new Error('המחיקה לא הצליחה');
            cache[col].delete(id); emit(col); void saveCache();
          },
        };
      },
    };
  },
};

const assets = {                                                           // תמונות (קמפיין / אסמכתא)
  async upload(b: Blob) {
    const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`; // חודש/מזהה.jpg
    const up = await supabase.storage.from('crm-files').upload(path, b, { contentType: b.type || 'image/jpeg' });
    if (up.error) throw new Error('העלאת התמונה נכשלה');
    const { data } = await supabase.storage.from('crm-files').createSignedUrl(path, 60 * 60 * 24 * 365 * 10); // קישור פרטי לעשר שנים
    return { id: path, url: data?.signedUrl ?? '' };
  },
};

// ---------- העלאה חד-פעמית של מה שנשמר בטלפון באפליקציה הישנה ----------
async function migrateOldPhoneData() {
  if (localStorage.getItem(MIGRATED)) return;                              // כבר עלה מהטלפון הזה
  let sent = 0;
  for (const c of COLS) {
    let arr: Doc[] | undefined;
    try { arr = await kvGet<Doc[]>(OLD_DB, 'crm_' + c); } catch { /* אין מאגר ישן */ }
    if (!Array.isArray(arr)) { try { arr = JSON.parse(localStorage.getItem('crm_' + c) || 'null') ?? undefined; } catch { /* אין */ } }
    for (const x of arr ?? []) {
      const id = String(x.id ?? '');
      if (!id || id.startsWith('demo_') || cache[c].has(id)) continue;     // בלי דוגמאות, ובלי לדרוס מה שכבר במסד
      const { id: _drop, ...doc } = x; void _drop;                         // המזהה נשמר בנפרד
      await put(c, id, doc); sent++;
    }
  }
  localStorage.setItem(MIGRATED, new Date().toISOString());                // רק אחרי שהכול עלה בהצלחה
  if (sent) console.info('crm: הועלו מהטלפון', sent, 'מסמכים');
}

// ---------- הפעלה ----------
async function start() {
  const { data: s } = await supabase.auth.getSession();                    // מחובר?
  if (!s.session) { block('ניהול הלקוחות פתוח רק לצוות. צריך להתחבר קודם', true); return; }
  const { data: me } = await supabase.from('staff').select('role,can_crm').eq('user_id', s.session.user.id).maybeSingle();
  if (!me || !(me.role === 'admin' || me.can_crm)) { block('אין לך גישה לניהול הלקוחות. נחמי יכולה לתת גישה', false); return; }

  try {                                                                    // פתיחה מיידית מהעותק בטלפון (אם יש)
    const saved = await kvGet<Record<Col, [string, Doc][]>>(CACHE_DB, 'all');
    if (saved) { COLS.forEach((c) => { cache[c] = new Map(saved[c] ?? []); }); ready = true; }
  } catch { /* אין עותק – נחכה למסד */ }

  window.__crmWait.forEach(([k, r]) => r(k === 'db' ? db : k === 'assets' ? assets : null)); // האפליקציה של יודי מקבלת את המסד
  window.claude = { use: (k: string) => Promise.resolve(k === 'db' ? db : k === 'assets' ? assets : null) };

  try { await loadAll(); await migrateOldPhoneData(); }                    // הנתונים העדכניים + העלאה מהטלפון הישן
  catch { if (!ready) { ready = true; emitAll(); } }                       // אין רשת: מציגים מה שיש (השמירה תודיע אם נכשלה)

  const refresh = () => { if (document.visibilityState === 'visible') loadAll().catch(() => {}); }; // רענון: חזרה למסך / כל חצי דקה
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30_000);
}

declare global {                                                           // תיאור למשתנים שהקובץ של יודי משתמש בהם
  interface Window { __crmWait: [string, (v: unknown) => void][]; claude: { use: (k: string) => Promise<unknown> } }
}

void start();
