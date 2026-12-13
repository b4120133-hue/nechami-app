// "שיתוף לאפליקציה" מהגלריה או מוואטסאפ (אנדרואיד): ה-Service Worker שם את הקובץ במגירה 'share-in', וכאן לוקחים אותו.
const BOX = 'share-in';                                          // אותו שם כמו ב-sw.js

export async function takeShared(): Promise<{ file?: File; title?: string; body?: string } | null> { // לוקח ומרוקן (לא נשאר בטלפון)
  if (!('caches' in window)) return null;                         // דפדפן בלי מגירות
  const c = await caches.open(BOX), meta = await c.match('meta'), f = await c.match('file');
  await caches.delete(BOX);
  if (!meta) return null;                                         // אין מה לקחת (רענון של הדף)
  const m = await meta.json() as { title: string; text: string; name: string; type: string };
  return { title: m.title || undefined, body: m.text || undefined, file: f ? new File([await f.blob()], m.name || 'קובץ', { type: m.type }) : undefined };
}
