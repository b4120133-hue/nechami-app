// זיכרון קטן בטלפון: מראה מיד את מה שנטען בפעם הקודמת, ובינתיים מביא גרסה טרייה מהמסד.
// כך האפליקציה נפתחת "מיידית" גם ברשת איטית, וגם בלי רשת בכלל (מה שנטען בפעם האחרונה).
// שלושה סוגי מפתחות:
//   קבועים (corners, new)  → localStorage, תמיד נשמרים
//   פריט/פינה (i:…, c:…)   → localStorage, רק 40 האחרונים (שלא יתמלא הזיכרון – באותו מקום שומרים גם את התחברות הצוות)
//   חיפוש (s:…)            → sessionStorage בלבד: נמחק כשסוגרים את האפליקציה
import { useEffect, useState } from 'react';                              // כלים של React

const PREFIX = 'nm2:';                                                     // קידומת לשמות בזיכרון הטלפון
const LRU = PREFIX + '_recent';                                            // רשימת מפתחות הפריט/פינה האחרונים
const MAX_RECENT = 40;                                                     // כמה פריטים/פינות שומרים לכל היותר

const store = (key: string): Storage => (key.startsWith('s:') ? sessionStorage : localStorage); // חיפוש – רק לביקור הזה
const capped = (key: string) => /^[ic]:/.test(key);                        // מפתח של פריט/פינה (מוגבל בכמות)

function read<T>(key: string): T | undefined {                             // קריאה מהזיכרון
  try { const raw = store(key).getItem(PREFIX + key); return raw ? (JSON.parse(raw) as T) : undefined; } // אם יש – מחזיר
  catch { return undefined; }                                              // זיכרון חסום/פגום – מתעלמים
}

export function peekItem<T extends { id: string }>(id: string): T | undefined { // פריט שכבר הופיע ברשימה (בית / פינה) → נפתח מיד
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREFIX + 'c:') && k !== PREFIX + 'new') continue;  // רק רשימות של פריטים
      const hit = (JSON.parse(localStorage.getItem(k) ?? '[]') as T[]).find?.((i) => i.id === id);
      if (hit) return hit;
    }
  } catch { /* זיכרון חסום/פגום */ }
}

export function dropItem(id: string) {                                     // פריט הורד מהקהילה → נעלם מיד מהרשימות ששמורות בטלפון
  try {
    localStorage.removeItem(PREFIX + 'i:' + id);
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREFIX + 'c:') && k !== PREFIX + 'new') continue;
      const list = JSON.parse(localStorage.getItem(k) ?? '[]') as { id: string }[];
      if (list.some?.((i) => i.id === id)) localStorage.setItem(k, JSON.stringify(list.filter((i) => i.id !== id)));
    }
  } catch { /* זיכרון חסום/פגום */ }
}

function write<T>(key: string, value: T) {                                 // כתיבה לזיכרון
  try {
    store(key).setItem(PREFIX + key, JSON.stringify(value));               // שומר
    if (!capped(key)) return;                                              // מפתח קבוע/חיפוש – סיימנו
    const list = [key, ...(JSON.parse(localStorage.getItem(LRU) ?? '[]') as string[]).filter((k) => k !== key)]; // הכי חדש ראשון
    list.splice(MAX_RECENT).forEach((k) => localStorage.removeItem(PREFIX + k)); // מוחק את הישנים מעבר למגבלה
    localStorage.setItem(LRU, JSON.stringify(list));                       // שומר את הרשימה המעודכנת
  } catch { /* מלא/חסום – לא קריטי */ }
}

setTimeout(() => {                                                         // ניקוי חד-פעמי (אחרי הפתיחה, לא מאט אותה):
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX + 's:'))   // חיפושים שנשמרו פעם לתמיד (גרסה קודמת)
      .forEach((k) => localStorage.removeItem(k));                         // – מוחקים
  } catch { /* זיכרון חסום */ }
}, 4000);

const inflight = new Map<string, Promise<unknown>>();                      // בקשות שכבר בדרך (שני מסכים שמבקשים אותו דבר = בקשה אחת)

function once<T>(key: string, load: () => Promise<T>): Promise<T> {        // מביא פעם אחת גם אם כמה רכיבים מבקשים יחד
  let p = inflight.get(key) as Promise<T> | undefined;                     // כבר בדרך?
  if (!p) {
    p = load().finally(() => inflight.delete(key));                        // לא – שולחים, ומשחררים כשהסתיים
    inflight.set(key, p);                                                  // ורושמים שהיא בדרך
  }
  return p;
}

type Fresh<T> = { key: string; data?: T; error?: string };                  // תוצאה טרייה + לאיזה מפתח היא שייכת

export function useCached<T>(key: string, load: () => Promise<T>) {        // "תביא לי נתונים, ותראה קודם את הישנים"
  const [fresh, setFresh] = useState<Fresh<T> | null>(null);              // מה שהגיע מהמסד

  useEffect(() => {                                                       // רץ כשהמסך נפתח / המפתח משתנה
    let alive = true;                                                     // מגן מעדכון אחרי שעזבו את המסך
    once(key, load)
      .then((data) => { write(key, data); if (alive) setFresh({ key, data }); })                // הצליח: שומר ומציג
      .catch((e) => { if (alive) setFresh({ key, error: e?.message ?? 'שגיאה בטעינה' }); });   // נכשל: שומר הודעה
    return () => { alive = false; };                                     // יציאה מהמסך – מפסיקים לעדכן
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);                                                              // טוען מחדש רק כשהמפתח משתנה

  const current = fresh?.key === key ? fresh : null;                      // מתעלמים מתוצאה של מפתח קודם (פינה אחרת)
  const data = current?.data ?? read<T>(key);                             // טרי אם יש, אחרת מהזיכרון
  return { data, error: current?.error ?? null, loading: !current };      // מה שהמסך צריך
}
