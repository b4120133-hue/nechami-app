// מסך מעבר: נפתח מקישור שהודבק בסטטוס וואטסאפ. סופר את הלחיצה (אם זה פרסום מסוים) ומיד מעביר לצ'אט. ציבורי.
import { useEffect, useState } from 'react';                              // כלים של React
import { useSearchParams } from 'react-router-dom';                        // הפרמטרים מהכתובת
import { track } from '../lib/api';                                        // ספירת לחיצה
import { safeTarget } from '../lib/walink';                                // בדיקת יעד בטוח

export default function Go() {
  const [sp] = useSearchParams();                                          // to (היעד) + i (איזה פרסום)
  const target = safeTarget(sp.get('to'));                                 // רק יעד וואטסאפ תקין
  const [stuck, setStuck] = useState(false);                               // אם ההעברה לא קרתה לבד
  useEffect(() => {
    if (!target) return;                                                   // אין יעד – מציגים הודעה
    const item = sp.get('i') || undefined;                                 // איזה פרסום (לספירה)
    track(item);                                                           // סופרים את הלחיצה (רק באתר האמיתי, לא לצוות)
    const t = setTimeout(() => location.replace(target), 250);             // רגע קצר (כדי שהספירה תצא) ואז לוואטסאפ
    const slow = setTimeout(() => setStuck(true), 1500);                   // אם עדיין כאן – כפתור ידני
    return () => { clearTimeout(t); clearTimeout(slow); };
  }, [target, sp]);

  return (
    <main className="page" style={{ textAlign: 'center', paddingTop: 60 }}>
      {target ? (
        <>
          <p className="note">פותחים לך את וואטסאפ…</p>
          {stuck && <a className="btn wide" href={target}>פתיחת וואטסאפ</a>}  {/* אם לא קפץ לבד */}
        </>
      ) : (
        <p className="note">הקישור לא תקין. בקשו מהמפרסם קישור מעודכן.</p>     // יעד לא בטוח / חסר
      )}
    </main>
  );
}
