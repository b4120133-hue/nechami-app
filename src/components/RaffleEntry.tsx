// הכניסה להגרלה מתוך פינת "הגרלות": כל ההגרלות עוברות דרך מסך ההגרלה (הרשמה + קישור אישי).
import { useEffect, useState } from 'react';                     // כלים של React
import { Link } from 'react-router-dom';
import { raffleInfo, type RaffleInfo } from '../lib/raffle';      // פתוחה? מה הפרס?

export function RaffleEntry({ admin }: { admin: boolean }) {
  const [info, setInfo] = useState<RaffleInfo | null>(null);
  useEffect(() => { raffleInfo().then(setInfo, () => {}); }, []);
  const open = !!info?.open;
  return (
    <section className="raffle-entry" aria-label="ההגרלה">
      <img src={`${import.meta.env.BASE_URL}brand-logo.png`} alt="" width={210} height={210} />   {/* הלוגו המקורי, גדול */}
      <b className="raffle-title">{info?.title || 'הגרלה בקהילה של נחמי'}</b>
      {open && info?.prize && <p className="raffle-prize">{info.prize}</p>}
      <p>{open ? 'נרשמים, מקבלים קישור אישי, וכל חבר שנרשם דרכו מוסיף כרטיסים' : 'ההגרלה הבאה תיפתח כאן. שווה לחזור'}</p>
      {open && <Link className="btn wide" to="/raffle">להשתתף בהגרלה</Link>}
      {admin && <Link className="btn ghost wide" to="/admin/raffle">ניהול ההגרלה (פתיחה, פרס, הגרלה)</Link>}
    </section>
  );
}
