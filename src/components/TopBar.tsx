// הפס העליון: חזרה, שם המסך, והלוגו של נחמי.
import { useNavigate } from 'react-router-dom';            // ניווט אחורה

export function TopBar({ title, back = true }: { title: string; back?: boolean }) {
  const nav = useNavigate();                               // כלי הניווט
  return (
    <header className="top">
      {back && (
        <button className="back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="חזרה"> {/* חזרה (או לבית אם נכנסו מקישור) */}
          →
        </button>
      )}
      <h1>{title}</h1>                                      {/* שם המסך */}
      <img className="logo" src={`${import.meta.env.BASE_URL}logo.png`} alt="הקהילה של נחמי" /> {/* הלוגו – הקובץ המקורי, בלי שינוי */}
    </header>
  );
}
