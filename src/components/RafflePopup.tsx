// חלון קופץ בכניסה הראשונה לקהל: "יש הגרלה! נרשמים ומשתפים – על כל חברה עוד כרטיסים". פעם אחת לטלפון, ורק כשההגרלה פתוחה.
import { useEffect, useState } from 'react';                       // כלים של React
import { useLocation, useNavigate } from 'react-router-dom';       // איפה אנחנו / מעבר למסך ההגרלה
import { hasStoredSession } from '../lib/supabase';               // מחובר כצוות? לא מקבל את החלון
import { myCode, raffleInfo, type RaffleInfo } from '../lib/raffle'; // פרטי ההגרלה / כבר נרשמה?

const SEEN = 'nm2:raffle-pop';                                     // כבר הוצג בטלפון הזה (לכל הגרלה לפי הכותרת)
const SKIP = /^\/(raffle|install|go|login|admin)/;                 // מסכים שלא קופצים בהם
const get = () => { try { return localStorage.getItem(SEEN); } catch { return null; } }; // מה נשמר
const put = (v: string) => { try { localStorage.setItem(SEEN, v); } catch { /* לא נשמר */ } };

export default function RafflePopup() {
  const { pathname } = useLocation();                              // המסך הנוכחי
  const go = useNavigate();                                        // מעבר מסך
  const [info, setInfo] = useState<RaffleInfo | null>(null);       // ההגרלה (רק אם צריך להציג)

  useEffect(() => {
    if (hasStoredSession() || myCode() || SKIP.test(pathname)) return; // צוות / כבר רשומה / מסך לא מתאים → לא קופצים
    let alive = true;                                              // מגן מעדכון אחרי יציאה
    const t = setTimeout(() => {                                   // שתי שניות אחרי הפתיחה (לא מפריע לטעינה)
      raffleInfo().then((x) => {
        if (alive && x.open && get() !== x.title && !document.querySelector('[data-pop]')) setInfo(x);      // פתוחה ועוד לא ראתה את ההגרלה הזו → מציגים
      }, () => {});                                                // אין רשת – לא מציגים
    }, 2000);
    return () => { alive = false; clearTimeout(t); };
  }, [pathname]);

  if (!info) return null;                                          // אין מה להציג
  const close = () => { put(info.title); setInfo(null); };         // לא יקפוץ שוב להגרלה הזו
  const join = () => { close(); go('/raffle'); };                   // למסך ההרשמה
  return (
    <div className="sheet-bg" onClick={close}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="pop-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><b id="pop-title">🎁 {info.title}</b><button className="icon-btn" onClick={close} aria-label="סגירה">✕</button></div>
        {info.prize && <p className="raffle-prize">🏆 {info.prize}</p>}
        <p>נרשמים בשנייה (שם וטלפון) ומקבלים {info.per_signup === 1 ? 'כרטיס' : `${info.per_signup} כרטיסים`}.</p>
        <p>אחר כך מקבלים קישור אישי לשתף עם חברים: <b>על כל מי שנרשם להגרלה דרכו – עוד {info.per_friend} כרטיסים!</b></p>
        <button className="btn wide" onClick={join}>להשתתף בהגרלה ←</button>
        <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={close}>לא עכשיו</button>
      </div>
    </div>
  );
}
