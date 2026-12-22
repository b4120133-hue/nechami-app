// כפתור "📲 להוריד את האפליקציה לטלפון" במסך הבית, לכל מי שנכנס. מי שכבר באפליקציה – לא רואה אותו.
import { useState, useSyncExternalStore } from 'react';           // כלים של React
import { install, installState, onInstallChange } from '../lib/install'; // ההתקנה

export function InstallButton({ startOpen = false }: { startOpen?: boolean }) { // startOpen: במסך ההתקנה – ההסבר פתוח מיד
  const st = useSyncExternalStore(onInstallChange, installState); // מה אפשר בטלפון הזה
  const [open, setOpen] = useState(startOpen);                    // ההסבר פתוח?
  if (st === 'hidden') return null;                               // מותקן / מחשב בלי תמיכה
  return (
    <section style={{ margin: '14px 0 4px' }} aria-label="התקנה">
      <button className="btn wide" aria-expanded={st === 'ready' ? undefined : open}
        onClick={() => (st === 'ready' ? void install().catch(() => {}) : setOpen(!open))}>📲 להוריד את האפליקציה לטלפון</button>
      {open && st === 'ios' && (                                  // אייפון: אפל מאפשרת רק ידנית
        <ol className="note small">
          <li>פותחים את הדף הזה ב-Safari.</li>
          <li>לוחצים על כפתור השיתוף ⬆️.</li>
          <li>גוללים ובוחרים „הוספה למסך הבית” ← „הוספה”.</li>
        </ol>)}
      {open && st === 'android' && (                              // דפדפן בלי כפתור התקנה
        <ol className="note small">
          <li>פותחים את הדף הזה ב-Chrome ולוחצים על ⋮ למעלה.</li>
          <li>בוחרים „התקנת האפליקציה” או „הוספה למסך הבית”.</li>
        </ol>)}
    </section>
  );
}
