// נקודת הפתיחה: כאן האפליקציה "נדלקת".
import './lib/install';                                          // תופס את אפשרות ההתקנה מוקדם
import { StrictMode } from 'react';                              // מצב בדיקות של React (מתריע על טעויות)
import { createRoot } from 'react-dom/client';                   // מחבר את React לדף
import App from './App';                                         // מפת המסכים
import { RootBoundary } from './components/LoadFailed';          // רשת ביטחון סביב כל האפליקציה
import './styles.css';                                           // העיצוב
import { startPresence } from './lib/presence';                  // אנשים שונים וזמן שהייה
import { track } from './lib/api';                               // ספירת כניסות
import { catchRef } from './lib/raffle';                        // נכנסו דרך קישור אישי להגרלה?
import { updateReady, watchWork } from './lib/update';           // מעבר שקט לגרסה חדשה (בלי שהמסך יקפוץ)

const old = location.hash.match(/^#t-1\.1\.(\d+)$/);             // קישור ישן? (למשל ‎#t-1.1.3)
if (old) location.replace(`#/legacy/${old[1]}`);                 // מתרגמים לכתובת החדשה

watchWork();                                                     // סופרים שמירות/העלאות בדרך – לא מחליפים גרסה באמצע
track();                                                         // "מישהו פתח את האפליקציה" (פעם אחת לביקור)
startPresence();                                                 // אנשים שונים וזמן שהייה (בלי שמות)
catchRef();                                                      // קישור הגרלה → נספר פעם אחת, והכתובת מתנקה

createRoot(document.getElementById('root')!).render(             // מציירים את האפליקציה בדף
  <StrictMode><RootBoundary><App /></RootBoundary></StrictMode>,  // עם רשת ביטחון: תקלה לא צפויה → הודעה, לא מסך לבן
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {      // רק בגרסה האמיתית (לא בפיתוח)
  const sw = navigator.serviceWorker;                            // קיצור
  const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? ''; // קובץ הקוד שהדף הזה רץ איתו
  const hadOld = !!sw.controller;                                // כבר היה SW (ישן או שלנו) כשהדף נפתח?
  sw.addEventListener('controllerchange', () => {                // SW חדש השתלט (עלתה גרסה חדשה)
    if (!hadOld) return;                                         // התקנה ראשונה – אין מה לרענן
    const ch = new MessageChannel();                             // שואלים את ה-SW החדש עם איזה קובץ קוד הוא עובד
    ch.port1.onmessage = (e) => { if (typeof e.data === 'string' && e.data && mine && !mine.endsWith(e.data)) updateReady(e.data); }; // שונה מהדף – נעבור לגרסה החדשה ברגע טבעי (מעבר מסך / חזרה לאפליקציה), לא באמצע מסך
    sw.controller?.postMessage('entry', [ch.port2]);             // השאלה
  });
  addEventListener('load', () => {                               // אחרי שהדף נטען (לא מתחרה בטעינה)
    sw.register(`${import.meta.env.BASE_URL}sw.js`).then((reg) => { // מפעיל עבודה מהירה/בלי רשת
      let last = Date.now();                                     // מתי בדקנו עדכון לאחרונה
      document.addEventListener('visibilitychange', () => {      // חזרו לאפליקציה שהייתה פתוחה ברקע (מסך הבית)
        if (document.visibilityState === 'visible' && Date.now() - last > 5 * 60_000) { // ועברו 5 דקות
          last = Date.now(); reg.update().catch(() => {});       // בודקים בשקט אם יש גרסה חדשה
        }
      });
    }).catch(() => {});                                          // דפדפן שחוסם – האפליקציה עובדת גם בלי
  });
}
