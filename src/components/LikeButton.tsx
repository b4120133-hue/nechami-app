// כפתור הלב במסך פריט. מגיב מיד בלחיצה; אם לא נשמר – חוזר למצב הקודם ואומר.
import { useState } from 'react';                                 // כלים של React
import { useCached } from '../lib/cache';                         // המספרים (מיד מהזיכרון)
import { isLiked, likeCounts, setLike } from '../lib/likes';      // הלבבות

export function LikeButton({ id }: { id: string }) {
  const counts = useCached('likes', likeCounts);                  // כמה לבבות לכל פריט
  const [on, setOn] = useState(() => isLiked(id));                // סימנתי?
  const [mine, setMine] = useState<number | null>(null);          // המספר אחרי הלחיצה שלי
  const [busy, setBusy] = useState(false);                        // נשלח עכשיו
  const [err, setErr] = useState(false);                          // לא נשמר
  const n = mine ?? counts.data?.[id] ?? 0;                       // מה מציגים

  async function toggle() {
    if (busy) return;                                             // לחיצה כפולה
    const next = !on, before = mine;
    setBusy(true); setErr(false); setOn(next); setMine(Math.max(0, n + (next ? 1 : -1))); // מיד על המסך
    try { const real = await setLike(id, next); if (real !== null) setMine(real); }
    catch { setOn(!next); setMine(before); setErr(true); }        // לא נשמר → חוזרים
    finally { setBusy(false); }
  }
  return (
    <>
      <button className={'btn ghost wide like' + (on ? ' on' : '')} style={{ marginTop: 16 }} aria-pressed={on} onClick={toggle}>
        <span aria-hidden>{on ? '❤️' : '🤍'}</span> אהבתי{n > 0 && <b> {n.toLocaleString('he-IL')}</b>}
      </button>
      {err && <p className="err" role="alert">לא נשמר. בודקים שיש אינטרנט ולוחצים שוב</p>}
    </>
  );
}
