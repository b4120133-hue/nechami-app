// חלון שנפתח מעל המסך (התפריט, חלון עריכה): הפוקוס נכנס פנימה, Esc סוגר, שאר המסך "קפוא", ובסגירה הפוקוס חוזר למקום.
import { useEffect, useRef, type RefObject } from 'react';                // כלים של React

export function useModal(open: boolean, box: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);                                           // תמיד הגרסה האחרונה של "סגירה"
  useEffect(() => { close.current = onClose; }, [onClose]);                // מתעדכן בלי לפתוח מחדש את החלון

  useEffect(() => {
    const el = box.current;                                                // החלון עצמו
    if (!open || !el) return;                                              // סגור – אין מה לעשות
    const back = document.activeElement as HTMLElement | null;             // מאיפה באנו (הכפתור שפתח)
    const root = document.getElementById('root');                          // כל האפליקציה
    const frozen = [...(root?.children ?? [])].filter((c) =>               // מה להקפיא: כל מה שמסביב לחלון
      !c.contains(el) && !c.hasAttribute('data-modal-keep') && !(c as HTMLElement).inert) as HTMLElement[];
    frozen.forEach((c) => { c.inert = true; });                            // אי אפשר להגיע אליו במקלדת / קורא מסך
    const first = el.querySelector<HTMLElement>('[autofocus]') ?? el;      // שדה עם autofocus, אחרת החלון עצמו
    first.focus({ preventScroll: true });                                  // הפוקוס נכנס לחלון
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); }; // Esc סוגר
    addEventListener('keydown', key);
    return () => {                                                         // בסגירה:
      removeEventListener('keydown', key);
      frozen.forEach((c) => { c.inert = false; });                         // משחררים את המסך
      if (back?.isConnected) back.focus({ preventScroll: true });          // הפוקוס חוזר לכפתור שפתח
    };
  }, [open, box]);
}
