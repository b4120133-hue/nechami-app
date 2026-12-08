// "חדש מאז הביקור הקודם": זוכרים בטלפון מתי היא הייתה כאן בפעם האחרונה. בלי שרת, בלי פרטים אישיים.
const KEY = 'lastVisit';                                                   // שם השמירה בטלפון
const GAP = 3 * 3600e3;                                                    // אפליקציה שהייתה ברקע יותר מ-3 שעות = ביקור חדש
let prev: number | null | undefined;                                       // הביקור הקודם (נקבע פעם אחת לכל ביקור)
let hiddenAt = 0;                                                          // מתי האפליקציה ירדה לרקע

function read(store: Storage): number | null {                             // קורא זמן שמור (או כלום)
  const v = Number(store.getItem(KEY));                                    // מספר (או 0/NaN אם אין)
  return v > 0 ? v : null;                                                 // רק זמן תקין
}

export function previousVisit(): number | null {                           // מתי היה הביקור הקודם (null = פעם ראשונה)
  if (prev !== undefined) return prev;                                     // כבר חושב בביקור הזה
  try {
    if (sessionStorage.getItem(KEY) !== null) prev = read(sessionStorage); // רענון באמצע ביקור – אותו "קודם"
    else {
      prev = read(localStorage);                                           // ביקור חדש: הקודם = מה שנשמר
      sessionStorage.setItem(KEY, String(prev ?? ''));                     // נעול לכל הביקור הזה
    }
    localStorage.setItem(KEY, String(Date.now()));                         // מעכשיו: "הייתה כאן עכשיו"
  } catch { prev = null; }                                                 // אין גישה לזיכרון (מצב פרטי) – כמו פעם ראשונה
  return prev;
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { // ירדה לרקע / חזרה
  try {
    if (document.hidden) { hiddenAt = Date.now(); localStorage.setItem(KEY, String(hiddenAt)); return; } // יצאה – שומרים את הרגע
    if (hiddenAt && Date.now() - hiddenAt > GAP) {                          // חזרה אחרי הרבה זמן (האפליקציה נשארה פתוחה ברקע)
      prev = hiddenAt;                                                     // "קודם" = מתי שיצאה
      sessionStorage.setItem(KEY, String(prev));                           // נעול לביקור החדש
    }
  } catch { /* אין זיכרון – לא נורא */ }
});
