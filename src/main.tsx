// נקודת הפתיחה: כאן האפליקציה "נדלקת".
import { StrictMode } from 'react';                              // מצב בדיקות של React (מתריע על טעויות)
import { createRoot } from 'react-dom/client';                   // מחבר את React לדף
import App from './App';                                         // מפת המסכים
import './styles.css';                                           // העיצוב
import { track } from './lib/api';                               // ספירת כניסות

const old = location.hash.match(/^#t-1\.1\.(\d+)$/);             // קישור ישן? (למשל ‎#t-1.1.3)
if (old) location.replace(`#/legacy/${old[1]}`);                 // מתרגמים לכתובת החדשה

track();                                                         // "מישהו פתח את האפליקציה" (פעם אחת לביקור)

createRoot(document.getElementById('root')!).render(             // מציירים את האפליקציה בדף
  <StrictMode><App /></StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {      // רק בגרסה האמיתית (לא בפיתוח)
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)); // מפעיל עבודה מהירה/בלי רשת
}
