// Service Worker: עובד ברקע בטלפון. שומר את קבצי האפליקציה כדי שתיפתח מיד, גם בלי רשת.
// באותו שם קובץ כמו באפליקציה הישנה – כך הטלפונים מחליפים אותה לבד לגרסה החדשה.
const VERSION = 'nm2-v1';                                     // ⚠️ להעלות מספר בכל שחרור, כדי שהטלפונים יתעדכנו
const SHELL = `shell-${VERSION}`;                             // שם המגירה של קבצי האפליקציה
const THUMBS = 'thumbs-v1';                                   // מגירה לתמונות ממוזערות

self.addEventListener('install', () => self.skipWaiting());   // גרסה חדשה נכנסת מיד, בלי לחכות

self.addEventListener('activate', (e) => {                    // אחרי התקנה
  e.waitUntil((async () => {
    for (const k of await caches.keys())                      // עובר על כל המגירות הישנות
      if (k !== SHELL && k !== THUMBS) await caches.delete(k); // מוחק מה שלא שייך לגרסה הזו (כולל האפליקציה הישנה)
    await self.clients.claim();                               // משתלט על כל החלונות הפתוחים
  })());
});

self.addEventListener('fetch', (e) => {                       // כל בקשה שהאפליקציה שולחת
  const url = new URL(e.request.url);                         // הכתובת המבוקשת
  if (e.request.method !== 'GET') return;                     // שליחות (טפסים) – לא נוגעים

  if (url.pathname.includes('/storage/v1/object/public/thumbs/')) { // תמונה ממוזערת
    e.respondWith(cacheFirst(THUMBS, e.request));             // מהזיכרון אם יש – הכי מהיר
    return;
  }
  if (url.origin !== location.origin) return;                 // מסד נתונים/דרייב – תמיד טרי, לא שומרים

  if (e.request.mode === 'navigate') {                        // פתיחת האפליקציה עצמה
    e.respondWith(networkFirst(SHELL, e.request));            // קודם מהרשת (גרסה עדכנית), בלי רשת – מהזיכרון
    return;
  }
  e.respondWith(cacheFirst(SHELL, e.request));                // קבצי קוד/עיצוב – השמות שלהם משתנים בכל גרסה, אז בטוח לשמור
});

async function cacheFirst(name, req) {                        // "מהזיכרון קודם"
  const cache = await caches.open(name);                      // פותח מגירה
  const hit = await cache.match(req);                         // יש שמור?
  if (hit) return hit;                                        // כן – מחזיר מיד
  const res = await fetch(req);                               // לא – מביא מהרשת
  if (res.ok) cache.put(req, res.clone());                    // ושומר לפעם הבאה
  return res;
}

async function networkFirst(name, req) {                      // "מהרשת קודם"
  const cache = await caches.open(name);                      // פותח מגירה
  try {
    const res = await fetch(req);                             // מנסה רשת
    if (res.ok) cache.put(req, res.clone());                  // מצליח – שומר עותק
    return res;
  } catch {
    return (await cache.match(req)) || (await cache.match('./')) || Response.error(); // אין רשת – העותק השמור
  }
}
