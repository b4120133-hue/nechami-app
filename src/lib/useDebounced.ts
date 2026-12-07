// "מחכה שיסיימו להקליד": מחזיר את הערך רק אחרי הפסקה קצרה, כדי לא לחפש על כל אות.
import { useEffect, useState } from 'react';                    // כלים של React

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);                            // הערך ה"רגוע"
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);                // מתעדכן אחרי X אלפיות שנייה
    return () => clearTimeout(t);                               // הוקלדה עוד אות – מתחילים לספור מחדש
  }, [value, ms]);
  return v;
}
