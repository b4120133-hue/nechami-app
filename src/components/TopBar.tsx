// הפס העליון: "תפריט" מימין, הלוגו של נחמי, שם המסך, ו"חזרה" משמאל. בבית: הלוגו גדול באמצע.
import { useState } from 'react';                                    // מצב פתוח/סגור של התפריט
import { useNavigate } from 'react-router-dom';                       // ניווט אחורה
import { Menu } from './Menu';                                       // התפריט עצמו
import { useAuth } from '../lib/auth';                               // מי מחובר (לפס "כמו הקהל")

export function TopBar({ title, back = true, item = false }: { title: string; back?: boolean; item?: boolean }) { // item = מסך פריט: פס כהה, לוגו באמצע, השם יורד לגל שמתחת לתמונה
  const nav = useNavigate();                                         // כלי הניווט
  const inApp = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0; // יש מסך קודם באפליקציה? (נשמר גם אחרי עדכון ורענון). נכנסו מקישור ישיר – "חזרה" = לבית
  const [open, setOpen] = useState(false);                           // התפריט פתוח?
  const { role, asPublic, setAsPublic } = useAuth();                 // נחמי במצב "כמו הקהל"?
  return (
    <>
      {role && asPublic && (                                         // פס קטן שמזכיר לנחמי שהיא רואה כמו הקהל
        <button className="as-public" onClick={() => setAsPublic(false)}>כך הקהל רואה · לחזרה למסך הניהול</button>
      )}
      <header className={'top' + (back ? '' : ' home') + (item ? ' item' : '')}>                 {/* בבית – כותרת גדולה וממורכזת */}
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label="תפריט" aria-expanded={open} aria-controls="main-menu">תפריט</button> {/* פותח את המגירה */}
        <img className="logo" src={`${import.meta.env.BASE_URL}brand-logo.png`} alt="הקהילה של נחמי" width={104} height={104} /> {/* הלוגו – הקובץ המקורי, בלי שינוי */}
        <h1 className={item ? 'sr-only' : undefined}>{title}</h1>     {/* במסך פריט – רק לקורא מסך (השם מוצג גדול למטה) */}                                              {/* שם המסך */}
        {back && (
          <button className="icon-btn" onClick={() => (inApp() ? nav(-1) : nav('/'))} aria-label="חזרה">חזרה</button> // חזרה (או לבית)
        )}
      </header>
      <Menu open={open} onClose={() => setOpen(false)} />
    </>
  );
}
