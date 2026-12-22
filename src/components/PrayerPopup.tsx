// חלון קופץ בכניסה: "השאירו שמות לתפילה בקברי צדיקים". נסגר → חוזר רק אחרי 3 ימים. שלח שמות → לא קופץ יותר.
import { useEffect, useState } from 'react';                       // כלים של React
import { Link, useLocation } from 'react-router-dom';              // מעבר לטופס / איפה אנחנו

const KEY = 'nm2:prayer-pop';                                      // מתי נסגר לאחרונה (או 'sent')
const DAYS = 3;                                                    // כל כמה ימים חוזר
const SKIP = /^\/(publish|install|go|login|admin|raffle)/;         // מסכים שלא קופצים בהם
const get = () => { try { return localStorage.getItem(KEY); } catch { return null; } }; // מה נשמר
const put = (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* לא נשמר */ } };
export const prayerSent = () => put('sent');                       // נקרא אחרי שליחת שמות – לא קופץ יותר
export const PRAYER_LINK = '/publish/prayer_names';               // הטופס

function due(): boolean {                                          // הגיע הזמן להציג?
  const v = get();
  if (v === 'sent') return false;                                  // כבר שלחה שמות
  return !v || Date.now() - Number(v) > DAYS * 86_400_000;         // לא נסגר אף פעם, או עברו 3 ימים
}

export default function PrayerPopup() {
  const { pathname } = useLocation();                              // המסך הנוכחי
  const [show, setShow] = useState(false);                         // מוצג?
  useEffect(() => {
    if (SKIP.test(pathname) || !due()) return;                     // לא כאן / לא עכשיו
    const t = setTimeout(() => setShow(true), 1200);               // רגע אחרי הפתיחה
    return () => clearTimeout(t);
  }, [pathname]);
  if (!show) return null;
  const close = () => { put(String(Date.now())); setShow(false); }; // יחזור בעוד 3 ימים
  return (
    <div className="sheet-bg" onClick={close} data-pop>
      <div className="sheet prayer-pop" role="dialog" aria-modal="true" aria-labelledby="prayer-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><span /><button className="icon-btn" onClick={close} aria-label="סגירה">✕</button></div>
        <p className="prayer-ico" aria-hidden>🙏</p>
        <h2 id="prayer-title" className="prayer-h">שמות לתפילה</h2>
        <p className="prayer-sub">נחמי יוצאת למסעות בקברי צדיקים ובמקומות קדושים,<br />ומתפללת על השמות של חברות הקהילה.</p>
        <p className="prayer-sub"><b>רפואה · זיווג · זרע של קיימא · פרנסה · ישועה</b></p>
        <Link className="btn wide" to={PRAYER_LINK} onClick={close}>להשאיר שמות לתפילה ←</Link>
        <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={close}>לא עכשיו</button>
      </div>
    </div>
  );
}
