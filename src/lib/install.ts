// התקנה כאפליקציה ("להוריד לטלפון"). הדפדפן שולח את האפשרות פעם אחת, מוקדם – לכן תופסים אותה כבר בפתיחה (main.tsx) ושומרים.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }; // מה שהדפדפן נותן

let saved: InstallEvent | null = null;                            // האפשרות להתקין (אנדרואיד / כרום)
let done = false;                                                 // הותקן עכשיו?
const subs = new Set<() => void>();                               // מי רוצה לדעת כשמשתנה
const tell = () => subs.forEach((f) => f());                      // מעדכנים את הכפתור

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as InstallEvent; tell(); }); // שומרים לכפתור שלנו
addEventListener('appinstalled', () => { saved = null; done = true; tell(); }); // הותקן → הכפתור נעלם

export type InstallState = 'ready' | 'ios' | 'android' | 'hidden'; // התקנה בלחיצה / הסבר לאייפון / הסבר לאנדרואיד / לא מציגים

export function inApp(): boolean {                                // פתוח מתוך האפליקציה המותקנת (ולא מהדפדפן)?
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}
const AFTER = 'open-after-install';                               // לאן לקפוץ בפתיחה הראשונה מהאפליקציה
export const rememberAfterInstall = (path: string) => { try { localStorage.setItem(AFTER, path); } catch { /* אין אחסון – לא נורא */ } };
export function takeAfterInstall(): string | null {              // פעם אחת: מחזיר ומוחק
  try { const p = localStorage.getItem(AFTER); if (p) localStorage.removeItem(AFTER); return p; } catch { return null; }
}

export function installState(): InstallState {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (done || standalone) return 'hidden';                        // כבר באפליקציה
  if (saved) return 'ready';                                      // אפשר להתקין בלחיצה
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'; // אפל לא מאפשרת כפתור
  return /Android/.test(navigator.userAgent) ? 'android' : 'hidden'; // אנדרואיד בלי תמיכה בכפתור → הסבר. מחשב → כלום
}
export function insideChatApp(): 'android' | 'ios' | null {     // נפתח מתוך וואטסאפ / פייסבוק / אינסטגרם? משם אי אפשר להתקין
  const ua = navigator.userAgent;
  if (!/WhatsApp|FBAN|FBAV|Instagram|Line\/|; wv\)/.test(ua)) return null; // דפדפן רגיל
  return /iPhone|iPad|iPod/.test(ua) ? 'ios' : 'android';         // איזה טלפון – ההסבר שונה
}
export function chromeIntent(): string {                          // אנדרואיד: קישור שפותח את אותו דף בכרום
  return `intent://${location.host}${location.pathname}${location.hash}#Intent;scheme=https;package=com.android.chrome;end`;
}
export const installLink = () => `${location.origin}${location.pathname}#/install`; // הקישור לסטטוס: "להוריד את האפליקציה"
export function onInstallChange(f: () => void) { subs.add(f); return () => { subs.delete(f); }; } // הרשמה לשינויים
export async function install() {                                 // פותח את חלון ההתקנה של הטלפון
  const e = saved; if (!e) return;
  saved = null;                                                   // אפשר להשתמש בו פעם אחת
  await e.prompt(); await e.userChoice; tell();                   // מחכים לבחירה ומעדכנים
}
