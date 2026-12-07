// זיכרון קטן בטלפון: מראה מיד את מה שנטען בפעם הקודמת, ובינתיים מביא גרסה טרייה מהמסד.
// כך האפליקציה נפתחת "מיידית" גם ברשת איטית.
import { useEffect, useState } from 'react';                              // כלים של React

const PREFIX = 'nm2:';                                                     // קידומת לשמות בזיכרון הטלפון

function read<T>(key: string): T | undefined {                             // קריאה מהזיכרון
  try { const raw = localStorage.getItem(PREFIX + key); return raw ? (JSON.parse(raw) as T) : undefined; } // אם יש – מחזיר
  catch { return undefined; }                                              // זיכרון חסום/פגום – מתעלמים
}

function write<T>(key: string, value: T) {                                 // כתיבה לזיכרון
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* מלא/חסום – לא קריטי */ }
}

type Fresh<T> = { key: string; data?: T; error?: string };                  // תוצאה טרייה + לאיזה מפתח היא שייכת

export function useCached<T>(key: string, load: () => Promise<T>) {        // "תביא לי נתונים, ותראה קודם את הישנים"
  const [fresh, setFresh] = useState<Fresh<T> | null>(null);              // מה שהגיע מהמסד

  useEffect(() => {                                                       // רץ כשהמסך נפתח / המפתח משתנה
    let alive = true;                                                     // מגן מעדכון אחרי שעזבו את המסך
    load()
      .then((data) => { if (alive) { write(key, data); setFresh({ key, data }); } })            // הצליח: שומר ומציג
      .catch((e) => { if (alive) setFresh({ key, error: e?.message ?? 'שגיאה בטעינה' }); });   // נכשל: שומר הודעה
    return () => { alive = false; };                                     // יציאה מהמסך – מפסיקים לעדכן
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);                                                              // טוען מחדש רק כשהמפתח משתנה

  const current = fresh?.key === key ? fresh : null;                      // מתעלמים מתוצאה של מפתח קודם (פינה אחרת)
  const data = current?.data ?? read<T>(key);                             // טרי אם יש, אחרת מהזיכרון
  return { data, error: current?.error ?? null, loading: !current };      // מה שהמסך צריך
}
