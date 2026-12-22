// נקודת הפתיחה: כאן האפליקציה "נדלקת".
import './lib/install';                                          // תופס את אפשרות ההתקנה מוקדם
import { StrictMode } from 'react';                              // מצב בדיקות של React (מתריע על טעויות)
import { createRoot } from 'react-dom/client';                   // מחבר את React לדף
import App from './App';                                         // מפת המסכים
import './styles.css';                                           // העיצוב
import { startPresence } from './lib/presence';                  // אנשים שונים וזמן שהייה
import { track } from './lib/api';                               // ספירת כניסות
import { catchRef } from './lib/raffle';                        // נכנסו דרך קישור אישי להגרלה?

const old = location.hash.match(/^#t-1\.1\.(\d+)$/);             // קישור ישן? (למשל ‎#t-1.1.3)
if (old) location.replace(`#/legacy/${old[1]}`);                 // מתרגמים לכתובת החדשה

track();                                                         // "מישהו פתח את האפליקציה" (פעם אחת לביקור)
startPresence();                                                 // אנשים שונים וזמן שהייה (בלי שמות)
catchRef();                                                      // קישור הגרלה → נספר פעם אחת, והכתובת מתנקה

createRoot(document.getElementById('root')!).render(             // מציירים את האפליקציה בדף
  <StrictMode><App /></StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {      // רק בגרסה האמיתית (לא בפיתוח)
  const sw = navigator.serviceWorker;                            // קיצור
  const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? ''; // קובץ הקוד שהדף הזה רץ איתו
  const hadOld = !!sw.controller;                                // כבר היה SW (ישן או שלנו) כשהדף נפתח?
  sw.addEventListener('controllerchange', () => {                // SW חדש השתלט (עלתה גרסה חדשה)
    if (!hadOld) return;                                         // התקנה ראשונה – אין מה לרענן
    const ch = new MessageChannel();                             // שואלים את ה-SW החדש עם איזה קובץ קוד הוא עובד
    ch.port1.onmessage = (e) => { if (e.data && !mine.endsWith(e.data)) autoUpdate(); }; // שונה מהדף – מתעדכנים לבד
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

function busy(): boolean {                                       // באמצע משהו? (מקלידה בטופס / סרטון מתנגן)
  const a = document.activeElement;                              // איפה הפוקוס
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true; // מקלידה – לא מרעננים לה מתחת לידיים
  return [...document.querySelectorAll('video,audio')].some((m) => !(m as HTMLMediaElement).paused); // סרטון/שמע מתנגן
}

function autoUpdate() {                                          // יש גרסה חדשה → מתעדכנים לבד, בלי לבקש לחיצה
  const now = () => { if (!busy()) { location.reload(); return true; } return false; }; // לא באמצע משהו → רענון שקט
  if (document.visibilityState === 'visible' && now()) return;   // על המסך ופנויה → עכשיו
  document.addEventListener('visibilitychange', () => {          // אחרת: כשהיא יוצאת לרגע וחוזרת
    if (document.visibilityState === 'visible') now();           // רענון כשחוזרים (נראה כמו פתיחה רגילה)
  });
  const t = setInterval(() => { if (document.visibilityState === 'visible' && now()) clearInterval(t); }, 20_000); // או כשסיימה להקליד / הסרטון נגמר
}
