// הפס העליון: תפריט (שלושה פסים, מימין), חזרה, שם המסך, והלוגו של נחמי.
import { useState } from 'react';                                    // מצב פתוח/סגור של התפריט
import { useNavigate } from 'react-router-dom';                      // ניווט אחורה
import { Menu } from './Menu';                                       // התפריט עצמו
import { useAuth } from '../lib/auth';                               // מי מחובר (לפס "כמו הקהל")

export function TopBar({ title, back = true }: { title: string; back?: boolean }) {
  const nav = useNavigate();                                         // כלי הניווט
  const [open, setOpen] = useState(false);                           // התפריט פתוח?
  const { role, asPublic, setAsPublic } = useAuth();                 // נחמי במצב "כמו הקהל"?
  return (
    <>
      {role && asPublic && (                                         // פס קטן שמזכיר לנחמי שהיא רואה כמו הקהל
        <button className="as-public" onClick={() => setAsPublic(false)}>👀 את רואה כמו הקהל · לחזרה למסך שלך</button>
      )}
      <header className="top">
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label="תפריט" aria-expanded={open} aria-controls="main-menu">☰</button> {/* שלושת הפסים (מחובר למגירה) */}
        {back && (
          <button className="icon-btn" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="חזרה">→</button> // חזרה (או לבית)
        )}
        <h1>{title}</h1>                                              {/* שם המסך */}
        <img className="logo" src={`${import.meta.env.BASE_URL}logo.png`} alt="הקהילה של נחמי" /> {/* הלוגו – הקובץ המקורי, בלי שינוי */}
      </header>
      <Menu open={open} onClose={() => setOpen(false)} />
    </>
  );
}
