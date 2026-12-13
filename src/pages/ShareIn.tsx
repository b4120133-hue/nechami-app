// לכאן מגיעים מ"שיתוף" בגלריה או בוואטסאפ (אנדרואיד). צוות → מסך ההעלאה עם הקובץ בפנים. קהל → "פרסום בקהילה".
import { useEffect, useRef } from 'react';                        // כלים של React
import { useNavigate } from 'react-router-dom';                  // מעבר למסך הבא
import { useAuth } from '../lib/auth';                           // מי משתף
import { keep } from '../lib/memory';                            // מעביר למסך ההעלאה
import { takeShared } from '../lib/share-in';                    // הקובץ ששותף

export default function ShareIn() {
  const { ready, role } = useAuth(), go = useNavigate(), done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;                           // מחכים לדעת מי זה; פעם אחת בלבד
    done.current = true;
    takeShared().catch(() => null).then((d) => {                  // לוקחים ומוחקים מהמגירה
      if (role && d) keep('draft', d);
      go(role ? '/admin/upload' : '/publish', { replace: true });
    });
  }, [ready, role, go]);
  return <p className="note">רגע…</p>;
}
