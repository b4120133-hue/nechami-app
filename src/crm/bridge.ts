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
function wipePhone() {                                                     // מוחקים מהטלפון את העותק של המערכת החדשה
  dbs.get(CACHE_DB)?.then((d) => d.close(), () => {}); dbs.delete(CACHE_DB); // סוגרים קודם, אחרת המחיקה מחכה
  try { indexedDB.deleteDatabase(CACHE_DB); } catch { /* אין */ }          // העותק של המערכת החדשה
  // את מה שהאפליקציה הישנה שמרה (OLD_DB) לא מוחקים אף פעם – אולי זה העותק היחיד של הלקוחות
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
    for (const op of outbox.values()) { if (op.doc) fresh[op.col].set(op.id, op.doc); else fresh[op.col].delete(op.id); } // שינויים שעוד לא נשלחו – נשארים על המסך
    COLS.forEach((c) => { cache[c] = fresh[c]; ver[c] = fv[c]; });
    ready = true; emitAll(); void saveCache();
    return;
  }
}

const CONFLICT = 'מישהו אחר שינה את זה בדיוק עכשיו במכשיר אחר. הנתונים רועננו – בודקים ושומרים שוב'; // שני מכשירים על אותו לקוח
class NetErr extends Error {}                                              // תקלת רשת (לא "אסור" ולא "התנגשות") – השינוי מחכה בטלפון
const isNet = (e: { message?: string } | null | undefined) =>             // האם זו תקלת רשת?
  !navigator.onLine || /fetch|network|load failed|timeout|abort/i.test(e?.message ?? '');

// ---------- תור שינויים שמור בטלפון (לא הולך לאיבוד בלי רשת, ברענון או בסגירה) ----------
type Op = { col: Col; id: string; doc: Doc | null };                       // שינוי שמחכה לשליחה (doc ריק = מחיקה)
const outbox = new Map<string, Op>();                                      // מפתח col/id → השינוי האחרון שעוד לא נשלח
async function saveOutbox() {                                              // שומרים את התור בטלפון לפני שליחה
  try { await kvSet(CACHE_DB, 'outbox', [...outbox]); } catch { /* אם נכשל – עדיין בזיכרון */ }
  showPending();                                                           // מעדכנים את הפס "ממתין"
}
let pill: HTMLDivElement | null = null;                                    // פס קטן בתחתית המסך
function say(text: string | null) {                                        // מציג/מסתיר הודעה קטנה
  if (!text) { pill?.remove(); pill = null; return; }
  if (!pill) {
    pill = document.createElement('div'); pill.setAttribute('role', 'status'); // מוכרז לקורא מסך
    pill.setAttribute('style', 'position:fixed;bottom:calc(12px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:9998;max-width:92vw;padding:10px 16px;border-radius:999px;background:#2b1250;border:1px solid #c9a24a;color:#f6f0e4;font:600 14px Heebo,sans-serif;text-align:center');
    document.body.appendChild(pill);
  }
  pill.textContent = text;
}
let sayUntil = 0;                                                          // הודעת התנגשות נשארת כמה שניות
function showPending() {                                                   // כמה שינויים מחכים לאינטרנט
  if (Date.now() < sayUntil) return;
  say(outbox.size ? `⏳ ${outbox.size} שינויים שמורים בטלפון ויישלחו כשיחזור אינטרנט` : null);
}

const queue = new Map<string, Promise<unknown>>();                        // שליחות לאותו מסמך – אחת אחרי השנייה
function send(key: string): Promise<void> {                                // שולחים את מה שבתור למסמך הזה (בתור)
  const run = (queue.get(key) ?? Promise.resolve()).catch(() => {}).then(() => flush(key));
  queue.set(key, run);
  run.finally(() => { if (queue.get(key) === run) queue.delete(key); }).catch(() => {}); // ניקוי
  return run;
}
async function flush(key: string) {                                        // ניסיון שליחה אחד של שינוי שמחכה
  const op = outbox.get(key);
  if (!op) return;                                                         // כבר נשלח
  try {
    if (op.doc) await write(op.col, op.id, op.doc); else await remove(op.col, op.id); // שמירה או מחיקה
    if (outbox.get(key) === op) { outbox.delete(key); await saveOutbox(); } // הצליח → יוצא מהתור (אם לא הגיע שינוי חדש בינתיים)
  } catch (e) {
    if (e instanceof NetErr) { showPending(); return; }                    // בלי רשת: נשאר בתור, יישלח אחר כך. לא "נכשל"
    if (outbox.get(key) === op) { outbox.delete(key); await saveOutbox(); } // התנגשות/אסור: השינוי נדחה
    void loadAll().catch(() => {});                                        // מחזירים את המצב האמיתי מהמסד
    sayUntil = Date.now() + 8000; say((e as Error).message);               // מודיעים (גם כשזה קרה ברקע)
    setTimeout(showPending, 8100);
    throw e;                                                               // ומי שחיכה לשמירה – מקבל את השגיאה
  }
}
function flushAll() { [...outbox.keys()].forEach((k) => send(k).catch(() => {})); } // מנסים לשלוח את כל מה שמחכה

async function change(col: Col, id: string, doc: Doc | null) {             // שינוי מהאפליקציה של יודי (שמירה או מחיקה)
  if (doc) cache[col].set(id, doc); else cache[col].delete(id);            // מיד על המסך
  emit(col); void saveCache();
  outbox.set(col + '/' + id, { col, id, doc });                            // נכנס לתור השמור בטלפון
  await saveOutbox();                                                      // קודם נשמר בטלפון – רק אחר כך שולחים
  return send(col + '/' + id);
}

async function write(col: Col, id: string, doc: Doc) {                     // שמירה אחת במסד, רק אם אף אחד לא שינה מאז
  gen++;                                                                   // רענון שרץ עכשיו – לא ידרוס את השמירה
  const known = ver[col].get(id);                                          // הגרסה שראינו
  let res = known
    ? await supabase.from('crm_docs').update({ doc }).eq('col', col).eq('id', id).eq('updated_at', known).select('updated_at') // רק אם אף אחד לא שינה מאז
    : await supabase.from('crm_docs').insert({ col, id, doc }).select('updated_at'); // מסמך חדש
  if (res.error && isNet(res.error)) throw new NetErr('אין רשת');
  if (known && !res.error && !res.data?.length) {                          // לא עודכן: או שמישהו שינה, או שנמחק
    const { data: now, error } = await supabase.from('crm_docs').select('updated_at').eq('col', col).eq('id', id).maybeSingle();
    if (error) throw isNet(error) ? new NetErr('אין רשת') : new Error('השמירה לא הצליחה');
    if (now) throw new Error(CONFLICT);                                    // שונה במכשיר אחר → לא דורסים
    res = await supabase.from('crm_docs').insert({ col, id, doc }).select('updated_at'); // נמחק בינתיים → נוצר מחדש
    if (res.error && isNet(res.error)) throw new NetErr('אין רשת');
  }
  if (res.error?.code === '23505') throw new Error(CONFLICT);              // נוצר במקביל במכשיר אחר
  if (res.error || !res.data?.length) throw new Error('השמירה לא הצליחה');
  gen++;
  ver[col].set(id, res.data[0].updated_at); void saveCache();              // הגרסה החדשה (התוכן כבר במסך)
}

async function remove(col: Col, id: string) {                              // מחיקה במסד, רק אם אף אחד לא שינה מאז
  gen++;                                                                   // רענון שרץ עכשיו – לא יחזיר את מה שנמחק
  const known = ver[col].get(id);                                          // הגרסה שראינו
  let q = supabase.from('crm_docs').delete().eq('col', col).eq('id', id);
  if (known) q = q.eq('updated_at', known);                                // לא מוחקים גרסה חדשה שלא ראינו
  const { data, error } = await q.select('id');
  if (error) throw isNet(error) ? new NetErr('אין רשת') : new Error('המחיקה לא הצליחה');
  if (known && !data?.length) {                                            // לא נמחק: או שכבר נמחק, או שמישהו שינה
    const { data: now, error: e2 } = await supabase.from('crm_docs').select('updated_at').eq('col', col).eq('id', id).maybeSingle();
    if (e2) throw isNet(e2) ? new NetErr('אין רשת') : new Error('המחיקה לא הצליחה');
    if (now) throw new Error(CONFLICT);                                    // שונה במכשיר אחר → לא מוחקים את השינוי שלו
  }
  gen++;
  ver[col].delete(id); void saveCache();                                   // נמחק (או כבר לא היה)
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
          set: (data: Doc) => change(col, id, JSON.parse(JSON.stringify(data))), // שמירה (עותק נקי) – דרך התור
          delete: () => change(col, id, null),                             // מחיקה – גם היא דרך התור ובודקת גרסה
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
  let sent = 0, found = 0, unread = false;                                 // כמה נשלחו; כמה היו בטלפון; האם משהו לא נקרא
  for (const c of COLS) {
    let arr: Doc[] | undefined;
    try { arr = await kvGet<Doc[]>(OLD_DB, 'crm_' + c); } catch { unread = true; }              // לא הצלחנו לקרוא → ננסה שוב בפעם הבאה
    if (!Array.isArray(arr)) { try { arr = JSON.parse(localStorage.getItem('crm_' + c) || 'null') ?? undefined; } catch { /* אין */ } }
    found += arr?.length ?? 0;
    for (const x of arr ?? []) {
      const id = String(x.id ?? '');
      if (!id || id.startsWith('demo_') || cache[c].has(id)) continue;     // בלי דוגמאות, ובלי לדרוס מה שכבר במסד
      const { id: _drop, ...doc } = x; void _drop;                         // המזהה נשמר בנפרד
      await change(c, id, doc); sent++;
    }
  }
  if (found && !unread && !outbox.size) localStorage.setItem(MIGRATED, new Date().toISOString()); // מסמנים רק כשהכול באמת הגיע למסד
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

  try { const ob = await kvGet<[string, Op][]>(CACHE_DB, 'outbox'); (ob ?? []).forEach(([k, op]) => outbox.set(k, op)); } catch { /* אין תור */ } // שינויים שלא נשלחו בפעם הקודמת
  for (const op of outbox.values()) { if (op.doc) cache[op.col].set(op.id, op.doc); else cache[op.col].delete(op.id); } // מוצגים מיד
  showPending();
  window.__crmWait.forEach(([k, r]) => r(k === 'db' ? db : k === 'assets' ? assets : null)); // האפליקציה של יודי מקבלת את המסד
  window.claude = { use: (k: string) => Promise.resolve(k === 'db' ? db : k === 'assets' ? assets : null) };

  try { await loadAll(); flushAll(); await migrateOldPhoneData(); }                    // הנתונים העדכניים + העלאה מהטלפון הישן
  catch { if (!ready) { ready = true; emitAll(); } }                       // אין רשת: מציגים מה שיש (השמירה תודיע אם נכשלה)

  const refresh = () => { if (document.visibilityState === 'visible') { flushAll(); loadAll().catch(() => {}); } }; // רענון: חזרה למסך / כל חצי דקה – קודם שולחים מה שמחכה
  addEventListener('online', flushAll);                                    // האינטרנט חזר → שולחים מיד
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30_000);
}

declare global {                                                           // תיאור למשתנים שהקובץ של יודי משתמש בהם
  interface Window { __crmWait: [string, (v: unknown) => void][]; claude: { use: (k: string) => Promise<unknown> } }
}

void start();
