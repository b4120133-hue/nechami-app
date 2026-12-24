// Service Worker: עובד ברקע בטלפון. שומר את קבצי האפליקציה כדי שתיפתח מיד, גם ברשת חלשה וגם בלי רשת.
// באותו שם קובץ כמו באפליקציה הישנה (nechami-v16) – כך הטלפונים מחליפים אותה לבד לגרסה החדשה, והמגירה הישנה נמחקת.
//
// איך מתעדכנים בלי שאף אחד יעשה כלום:
//   כל בנייה כותבת כאן (vite.config.ts) את רשימת הקבצים שלה ו-VERSION חדש → הקובץ משתנה → הדפדפן מזהה גרסה חדשה בפתיחה הבאה,
//   מוריד אותה ברקע למגירה חדשה, ובפתיחה שאחריה היא זו שנפתחת. אם האפליקציה פתוחה – היא מתרעננת לבד לגרסה החדשה (לא באמצע הקלדה או סרטון).
// למה אין מסך לבן: index.html והקבצים שהוא מפנה אליהם יושבים תמיד באותה מגירה (של אותה גרסה), ונבדק שהם מתאימים זה לזה.
const VERSION = '36e723cc0d1d';                                        // __VERSION__ (מוחלף בבנייה – אין צורך לשנות ידנית)
const ENTRY = "assets/main-Bw_V4YBf.js";                                             // __ENTRY__ (קובץ הקוד הראשי של הגרסה הזו)
const PRECACHE = ["assets/main-Bw_V4YBf.js","assets/main-DEzsSMwq.css","assets/rolldown-runtime-BLXQ4ufn.js","assets/supabase-D9hau3Wd.js","assets/config-D1-BHo-m.js","assets/Advertise-CL3vf-z-.js","assets/forms-BnsHD53b.js","assets/CornerPage-Bhq8C9q9.js","assets/Coupon-CfsTU08R.js","assets/coupon-aeHxxHUV.js","assets/MediaView-BLKfcF7_.js","assets/storage-BLRoCtiv.js","assets/ItemPage-DKJ7EAay.js","assets/likes-KQjOwS17.js","assets/LegacyCorner-ii2m-ooA.js","assets/Liked-BVmccF6Z.js","assets/New-CAkdRltC.js","assets/RafflePopup-Cje2dxI1.js","assets/RequestForm--T7cBZm0.js","logo.png","brand-logo.png","icon-192.png","manifest.webmanifest","fonts/SecularOne.woff2","fonts/Heebo.woff2"];                                          // __PRECACHE__ (קבצי האפליקציה לקהל: נשמרים מראש)
const BUILT = 1798106204165;                                              // __BUILT__ (מתי נבנתה הגרסה הזו – מוחלף בבנייה)
const META = 'nm-meta';                                       // מגירה קטנה: איזו גרסה פעילה כאן וממתי
const HOLD = 30 * 60_000;                                     // חצי שעה אחרי עדכון לא חוזרים לגרסה ישנה יותר (שרת התוכן מגיש לפעמים קובץ ישן בדקות שאחרי פרסום)
const SHELL = `shell-${VERSION}`;                             // המגירה של הגרסה הזו
const THUMBS = 'thumbs-v1';                                   // מגירה לתמונות ממוזערות (משותפת לכל הגרסאות)
const MAX_THUMBS = 150;                                       // כמה תמונות שומרים לכל היותר (שלא יתמלא הטלפון)
const SCOPE = new URL(self.registration.scope).pathname;      // ‎/nechami-app/
const SHELL_PATHS = [SCOPE, `${SCOPE}index.html`];            // כתובות שהן "פתיחת האפליקציה" (כל השאר – למשל yafa/, crm/, studio/ – לא)

self.addEventListener('install', (e) => {                     // גרסה חדשה מגיעה
  self.skipWaiting();                                         // נכנסת לתוקף מיד כשההורדה מצליחה
  e.waitUntil((async () => {
    if (await stale()) throw new Error('גרסה ישנה מזו שפעילה'); // השרת הגיש קובץ ישן רגע אחרי עדכון → לא מתקינים (אחרת האפליקציה קופצת קדימה ואחורה)
    try { await precache(); }                                 // מורידים את הגרסה
    catch (err) {                                             // נכשל באמצע →
      const act = self.registration.active && (await caches.open(META).then((c) => c.match('active')).then((r) => (r ? r.json() : null)).catch(() => null)); // מה פעיל עכשיו
      if (!act || act.version !== VERSION) await caches.delete(SHELL); // לא משאירים מגירה חצי-מלאה (אבל לא מוחקים את המגירה של הגרסה הפעילה, אם זו אותה גרסה)
      throw err;                                              // וההתקנה נכשלת: נשארים בגרסה הקודמת, ננסה שוב בפתיחה הבאה
    }
  })());
});

async function stale() {                                      // האם הקובץ הזה ישן מהגרסה שכבר פעילה כאן (ועודכנה ממש עכשיו)?
  if (!BUILT || !self.registration.active) return false;      // אין מה להשוות (פיתוח / התקנה ראשונה)
  try {
    const hit = await (await caches.open(META)).match('active'); // מה נרשם כשהגרסה הפעילה נכנסה
    const act = hit ? await hit.json() : null;                // { version, built, at }
    const since = act ? Date.now() - act.at : -1;             // כמה זמן היא פעילה
    return !!act && act.built > BUILT && since >= 0 && since < HOLD; // חדשה מאיתנו, ונכנסה בחצי השעה האחרונה → אנחנו קובץ ישן שהשרת עוד מגיש
  } catch { return false; }                                   // אין גישה למגירה – מתקינים כרגיל
}

async function precache() {                                   // מוריד את הגרסה החדשה למגירה שלה
  const cache = await caches.open(SHELL);                   // מגירה חדשה
  const res = await fetch(new Request('./', { cache: 'no-cache' })); // index.html טרי מהשרת (לא מהזיכרון של הדפדפן)
  if (!res.ok) throw new Error('index ' + res.status);      // נכשל → ההתקנה נכשלת, נשארים בגרסה הקודמת וננסה שוב
  if (ENTRY && !(await res.clone().text()).includes(ENTRY)) // השרת עוד מגיש index ישן (שרת התוכן מתעדכן לאט)?
    throw new Error('index לא תואם לגרסה');                 // לא שומרים זוג לא תואם – ננסה שוב בפתיחה הבאה
  await cache.put('./', res);                               // שומרים את index.html
  await Promise.all(PRECACHE.map(async (u) => {             // וכל קובץ שהוא צריך
    const r = await fetch(new Request(u, { cache: /\/assets\//.test(new URL(u, self.location).pathname) ? 'default' : 'no-cache' })); // קבצים עם חתימה בשם – גם מהזיכרון; אחרים – בבדיקה מול השרת
    if (!good(r)) throw new Error(u + ' ' + r.status);      // חסר קובץ → לא מתקינים גרסה חצי-שבורה
    await cache.put(u, r);
  }));
}

function good(res) {                                          // תשובה ששווה לשמור: הצליחה, ואינה דף HTML במקום קובץ קוד
  return res.ok && !(/\.(js|css)$/.test(new URL(res.url || 'x:/').pathname) && (res.headers.get('content-type') || '').includes('text/html')); // (יש שרתים שמחזירים את index.html לכל קובץ חסר)
}

self.addEventListener('activate', (e) => {                    // הגרסה החדשה נכנסת
  e.waitUntil((async () => {
    for (const k of await caches.keys())                      // עובר על כל המגירות
      if (k !== SHELL && k !== THUMBS && k !== 'share-in' && k !== META) await caches.delete(k); // מוחק מה שלא שייך לגרסה הזו (כולל nechami-v16 של האפליקציה הישנה)
    await caches.open(META).then((c) => c.put('active', new Response(JSON.stringify({ version: VERSION, built: BUILT, at: Date.now() })))).catch(() => {}); // רושמים: זו הגרסה הפעילה, מעכשיו
    await self.clients.claim();                               // משתלט על החלונות הפתוחים (הם מתרעננים לבד לגרסה החדשה)
  })());
});

self.addEventListener('message', (e) => {                     // הדף שואל "עם איזה קובץ קוד אתה עובד?"
  if (e.data === 'entry' && e.ports[0]) e.ports[0].postMessage(ENTRY); // עונים – כך הדף יודע אם הוא ישן
});

self.addEventListener('fetch', (e) => {                       // כל בקשה שהאפליקציה שולחת
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).origin === location.origin && new URL(req.url).pathname === `${SCOPE}share`) { e.respondWith(shareIn(req)); return; } // "שיתוף" מהגלריה / וואטסאפ
  if (req.method !== 'GET') return;                           // שליחות (טפסים) – לא נוגעים
  const url = new URL(req.url);                               // הכתובת המבוקשת

  if (isThumb(url)) { e.respondWith(thumb(req)); return; }    // תמונה ממוזערת – מהזיכרון אם יש
  if (url.origin !== location.origin) return;                 // מסד נתונים/כניסה/דרייב – תמיד מהרשת, אף פעם לא נשמר כאן

  if (req.mode === 'navigate') {                              // פתיחת דף
    if (SHELL_PATHS.includes(url.pathname)) e.respondWith(openApp(req)); // האפליקציה – מהמגירה (מיידי)
    else if (url.pathname.startsWith(`${SCOPE}crm/`) || url.pathname.startsWith(`${SCOPE}studio/`)) e.respondWith(networkFirst(req)); // ניהול לקוחות / סטודיו – מהרשת, בלי רשת מהזיכרון
    return;                                                   // כל דף אחר (למשל yafa/) – כרגיל, בלי התערבות
  }
  if (url.pathname.startsWith(`${SCOPE}assets/`)) { e.respondWith(asset(req)); return; } // קבצי קוד/עיצוב עם חתימה בשם
  if (PRECACHE.some((u) => new URL(u, self.location).pathname === url.pathname)) // לוגו/אייקונים/מניפסט
    e.respondWith(caches.match(req, { cacheName: SHELL, ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req)));
});

async function shareIn(req) {                                 // קובץ ששותף לאפליקציה: נשמר רגע במגירה, והמסך לוקח אותו (src/lib/share-in.ts)
  try {
    const d = await req.formData(), f = d.get('file'), c = await caches.open('share-in');
    const text = [d.get('text'), d.get('url')].filter(Boolean).join('\n');
    const has = f && typeof f !== 'string' && f.size > 0;     // יש קובץ?
    await c.delete('file');                                   // לא מערבבים עם שיתוף קודם
    if (has) await c.put('file', new Response(f));
    await c.put('meta', new Response(JSON.stringify({ title: d.get('title') || '', text, name: has ? f.name : '', type: has ? f.type : '' })));
  } catch { /* לא נקרא – המסך ייפתח ריק */ }
  return Response.redirect(`${SCOPE}#/share`, 303);           // ומשם למסך ההעלאה
}

async function openApp(req) {                                 // פתיחת האפליקציה: מהמגירה אם הגרסה שלמה, אחרת מהרשת
  const cache = await caches.open(SHELL);
  const hit = await cache.match('./', { ignoreVary: true });  // index.html של הגרסה הזו (בלי ?t= / ?code= – האפליקציה קוראת אותם בעצמה)
  if (hit && (!ENTRY || (await cache.match(ENTRY, { ignoreVary: true })))) return hit; // יש index וגם הקובץ הראשי שלו → פותחים מיד
  try {                                                       // אין (התקנה עוד לא הסתיימה / נמחק) → מהרשת
    return await fetch(req, { cache: 'no-cache' });           // index טרי (לא מהזיכרון של הדפדפן – שלא יפנה לקבצים שנמחקו)
  } catch {
    return hit || Response.error();                           // אין רשת – מה שיש
  }
}

async function asset(req) {                                   // קובץ עם חתימה בשם: התוכן לעולם לא משתנה → מהזיכרון קודם
  const hit = await caches.match(req, { ignoreVary: true });  // בכל המגירות. ignoreVary: שרתים ששולחים Vary: Origin לא יגרמו לפספוס (נבדק: בלי זה לא נפתח בלי רשת)
  if (hit) return hit;                                        // יש – מיידי
  const res = await fetch(req);                               // אין – מהרשת (מסך שנפתח לראשונה, או מסך צוות)
  if (good(res)) { const c = await caches.open(SHELL); await c.put(req, res.clone()); } // ושומרים לגרסה הזו (לפעם הבאה / בלי רשת)
  return res;                                                 // קובץ שנמחק מהשרת → 404 → האפליקציה טוענת את עצמה מחדש לגרסה החדשה
}

async function networkFirst(req) {                            // "מהרשת קודם" (ניהול לקוחות, סטודיו)
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-cache' });      // מנסה רשת
    if (res.ok) await cache.put(req, res.clone());            // מצליח – שומר עותק
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true, ignoreVary: true })) || Response.error(); // אין רשת – העותק השמור
  }
}

function isThumb(url) {                                       // תמונה ממוזערת? (מהאחסון שלנו או מגוגל)
  return url.pathname.includes('/storage/v1/object/public/thumbs/') ||
    (url.hostname === 'lh3.googleusercontent.com' && url.pathname.startsWith('/d/')) ||
    url.pathname.startsWith('/_x/lh3/d/');                    // אותן תמונות מגוגל – דרך הכתובת שלנו (api.nechami-app.com)
}

async function thumb(req) {                                   // תמונות: מהזיכרון קודם, עם תקרת כמות
  const cache = await caches.open(THUMBS);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;                                        // יש – מיידי וגם בלי רשת
  const res = await fetch(req);                               // אין – מהרשת
  if (res.ok && res.type !== 'opaque') {                      // שומרים רק תשובה "שקופה" (crossOrigin): תשובה אטומה תופסת בזיכרון פי מאות מגודלה
    cache.put(req, res.clone()).then(async () => {            // שומרים ברקע (לא מעכבים את התמונה)
      const keys = await cache.keys();                        // כמה יש עכשיו
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_THUMBS))) await cache.delete(k); // הכי ישנות יוצאות
    }).catch(() => {});                                       // זיכרון מלא – לא קריטי
  }
  return res;
}

// ---------- התראות לטלפון (תוכן חדש) ----------
self.addEventListener('push', (e) => {                        // הגיעה התראה מהשרת
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; } // תוכן לא צפוי – מציגים כטקסט
  e.waitUntil(self.registration.showNotification(d.title || 'הקהילה של נחמי', { // חובה להציג משהו (אחרת הדפדפן חוסם)
    body: d.body || 'עלה תוכן חדש',                           // "חדש: ..."
    icon: `${SCOPE}icon-192.png`,                             // האייקון של האפליקציה
    badge: `${SCOPE}icon-192.png`,
    dir: 'rtl', lang: 'he',                                   // עברית
    tag: d.tag || 'new-item',                                 // כמה התראות ברצף → אחת מתחלפת (לא ערימה)
    renotify: true,
    data: { url: `${SCOPE}${d.url && /^#\/[\w/-]{0,80}$/.test(d.url) ? d.url : ''}` }, // לאן פותחים (רק כתובת פנימית)
  }));
});

self.addEventListener('notificationclick', (e) => {           // לחצו על ההתראה
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || SCOPE;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); // האפליקציה כבר פתוחה?
    for (const w of wins) {
      if (new URL(w.url).pathname.startsWith(SCOPE) && 'focus' in w) { await w.focus(); return w.navigate(url).catch(() => {}); } // כן – לשם
    }
    return self.clients.openWindow(url);                      // לא – פותחים
  })());
});
