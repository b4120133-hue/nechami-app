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
const dbs = new Map<string, Promise<IDBDatabase>>();                       // מאגר שכבר נפתח – לא פותחים שוב בכל קריאה
function openDb(name: string): Promise<IDBDatabase> {                      // פותח מאגר מקומי (ויוצר אם אין)
  let p = dbs.get(name);
  if (!p) { p = rawOpen(name); dbs.set(name, p); p.catch(() => dbs.delete(name)); } // נכשל → ננסה שוב בפעם הבאה
  return p;
}
function rawOpen(name: string): Promise<IDBDatabase> {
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
function wipePhone() {                                                     // מוחקים מהטלפון כל עותק של הלקוחות
  dbs.get(CACHE_DB)?.then((d) => d.close(), () => {}); dbs.delete(CACHE_DB); // סוגרים קודם, אחרת המחיקה מחכה
  try { indexedDB.deleteDatabase(CACHE_DB); } catch { /* אין */ }          // העותק של המערכת החדשה
  if (localStorage.getItem(MIGRATED)) {                                    // מה שהאפליקציה הישנה שמרה – כבר עלה למסד, אז מוחקים גם אותו
    try { indexedDB.deleteDatabase(OLD_DB); } catch { /* אין */ }
    COLS.forEach((c) => { try { localStorage.removeItem('crm_' + c); } catch { /* אין */ } });
  }
}
function block(msg: string, withLogin: boolean, wipe = true) {             // מכסה את כל המסך בהודעה ברורה
  if (wipe) wipePhone();                                                   // אין גישה → לא משאירים עותק של הלקוחות בטלפון
  const el = document.createElement('div');
  el.setAttribute('style', 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:24px;background:#1c0a33;color:#f6f0e4;font:500 18px Heebo,sans-serif;text-align:center');
  el.innerHTML = `<div><p style="margin:0 0 18px">${msg}</p>${withLogin
    ? '<a href="../#/login" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#c9a24a;color:#1c0a33;font-weight:800;text-decoration:none">כניסת צוות</a>'
    : '<a href="../#/" style="color:#f3dc92">חזרה לאפליקציה</a>'}</div>`;
  document.body.appendChild(el);
}

// ---------- המסד שהאפליקציה של יודי מקבלת ----------
const cache: Record<Col, Map<string, Doc>> = { customers: new Map(), orders: new Map(), settings: new Map() }; // מה שידוע לנו
const ver: Record<Col, Map<string, string>> = { customers: new Map(), orders: new Map(), settings: new Map() }; // "גרסה" של כל מסמך (מתי שונה במסד)
const listeners: Record<Col, ((s: Snap) => void)[]> = { customers: [], orders: [], settings: [] };
let ready = false;                                                         // האם כבר יש נתונים להציג
let gen = 0;                                                               // מונה שמירות – שרענון לא ידרוס שמירה שקרתה באמצע
let loading: Promise<void> | null = null;                                  // רענון אחד בכל פעם

function emit(col: Col) {                                                  // מודיעים לאפליקציה: "זה המצב העדכני"
  const snap: Snap = [...cache[col]].map(([id, doc]) => ({ id, data: () => doc }));
  listeners[col].forEach((cb) => cb(snap));
}
function emitAll() { COLS.forEach(emit); }

async function saveCache() {                                               // שומרים עותק בטלפון
  try { await kvSet(CACHE_DB, 'all', Object.fromEntries(COLS.map((c) => [c, [...cache[c]]]))); await kvSet(CACHE_DB, 'ver', Object.fromEntries(COLS.map((c) => [c, [...ver[c]]]))); } catch { /* לא קריטי */ } // גם הגרסאות
}

function loadAll(): Promise<void> {                                        // מביאים הכול מהמסד (אם כבר באמצע – מחכים לאותו רענון)
  if (!loading) loading = fetchAll().finally(() => { loading = null; });
  return loading;
}
async function fetchAll() {
  for (let attempt = 0; attempt < 3; attempt++) {                          // עד 3 ניסיונות, אם נשמר משהו באמצע
    const g = gen;                                                         // מצב השמירות בהתחלה
    const fresh: Record<Col, Map<string, Doc>> = { customers: new Map(), orders: new Map(), settings: new Map() };
    const fv: Record<Col, Map<string, string>> = { customers: new Map(), orders: new Map(), settings: new Map() };
    for (let from = 0; ; from += 1000) {                                   // בדפים של 1000
      const { data, error } = await supabase.from('crm_docs').select('col,id,doc,updated_at').order('col').order('id').range(from, from + 999);
      if (error) throw error;
      for (const r of data ?? []) { fresh[r.col as Col]?.set(r.id, r.doc as Doc); fv[r.col as Col]?.set(r.id, r.updated_at); }
      if (!data || data.length < 1000) break;                              // הדף האחרון
    }
    if (g !== gen) continue;                                               // נשמר משהו בזמן הטעינה → התמונה ישנה, מביאים שוב
    COLS.forEach((c) => { cache[c] = fresh[c]; ver[c] = fv[c]; });
    ready = true; emitAll(); void saveCache();
    return;
  }
}

const CONFLICT = 'מישהו אחר שינה את זה בדיוק עכשיו במכשיר אחר. הנתונים רועננו – בודקים ושומרים שוב'; // שני מכשירים על אותו לקוח
const queue = new Map<string, Promise<unknown>>();                        // שמירות לאותו מסמך – אחת אחרי השנייה
function put(col: Col, id: string, doc: Doc) {                             // שמירה של מסמך אחד (בתור)
  const key = col + '/' + id;
  const run = (queue.get(key) ?? Promise.resolve()).catch(() => {}).then(() => write(col, id, doc)); // מחכים לשמירה הקודמת של אותו מסמך
  queue.set(key, run);
  run.finally(() => { if (queue.get(key) === run) queue.delete(key); }).catch(() => {}); // ניקוי התור
  return run;
}
async function write(col: Col, id: string, doc: Doc) {
  gen++;                                                                   // רענון שרץ עכשיו – לא ידרוס את השמירה
  const known = ver[col].get(id);                                          // הגרסה שראינו
  let res = known
    ? await supabase.from('crm_docs').update({ doc }).eq('col', col).eq('id', id).eq('updated_at', known).select('updated_at') // רק אם אף אחד לא שינה מאז
    : await supabase.from('crm_docs').insert({ col, id, doc }).select('updated_at'); // מסמך חדש
  if (known && !res.error && !res.data?.length) {                          // לא עודכן: או שמישהו שינה, או שנמחק
    const { data: now, error } = await supabase.from('crm_docs').select('updated_at').eq('col', col).eq('id', id).maybeSingle();
    if (error) throw new Error('השמירה לא הצליחה');
    if (now) { void loadAll().catch(() => {}); throw new Error(CONFLICT); } // שונה במכשיר אחר → לא דורסים
    res = await supabase.from('crm_docs').insert({ col, id, doc }).select('updated_at'); // נמחק בינתיים → נוצר מחדש
  }
  if (res.error?.code === '23505') { void loadAll().catch(() => {}); throw new Error(CONFLICT); } // נוצר במקביל במכשיר אחר
  if (res.error || !res.data?.length) throw new Error('השמירה לא הצליחה');
  gen++;
  cache[col].set(id, doc); ver[col].set(id, res.data[0].updated_at); emit(col); void saveCache();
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
            gen++;                                                         // רענון שרץ עכשיו – לא יחזיר את מה שנמחק
            const { error } = await supabase.from('crm_docs').delete().eq('col', col).eq('id', id);
            if (error) throw new Error('המחיקה לא הצליחה');
            gen++;
            cache[col].delete(id); ver[col].delete(id); emit(col); void saveCache();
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
    const { data } = await supabase.storage.from('crm-files').createSignedUrl(path, 60 * 60 * 24 * 365 * 10); // קישור פרטי (ארוך – האפליקציה של יודי שומרת אותו)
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
  const { data: me, error: meErr } = await supabase.from('staff').select('role,can_crm').eq('user_id', s.session.user.id).maybeSingle();
  if (!meErr && (!me || !(me.role === 'admin' || me.can_crm))) { block('אין לך גישה לניהול הלקוחות. נחמי יכולה לתת גישה', false); return; } // המסד ענה: אין גישה

  let saved: Record<Col, [string, Doc][]> | undefined;                     // העותק בטלפון (אם יש)
  try { saved = await kvGet<Record<Col, [string, Doc][]>>(CACHE_DB, 'all'); } catch { /* אין עותק – נחכה למסד */ }
  if (meErr && !saved) { block('אין חיבור לאינטרנט. מתחברים ונכנסים שוב', false, false); return; } // בלי רשת ובלי עותק – ובלי למחוק כלום
  if (saved) { COLS.forEach((c) => { cache[c] = new Map(saved![c] ?? []); }); ready = true; } // פתיחה מיידית מהעותק (גם בלי רשת)
  if (saved) try { const v = await kvGet<Record<Col, [string, string][]>>(CACHE_DB, 'ver'); if (v) COLS.forEach((x) => { ver[x] = new Map(v[x] ?? []); }); } catch { /* בלי גרסאות – יתרענן מהמסד */ }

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
