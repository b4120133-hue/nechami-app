// הכניסה להגרלה מתוך פינת "הגרלות": כל ההגרלות עוברות דרך מסך ההגרלה (הרשמה + קישור אישי).
import { useEffect, useState } from 'react';                     // כלים של React
import { Link } from 'react-router-dom';
import { raffleInfo, type RaffleInfo } from '../lib/raffle';      // פתוחה? מה הפרס?

export function RaffleEntry({ admin }: { admin: boolean }) {
  const [info, setInfo] = useState<RaffleInfo | null>(null);
  useEffect(() => { raffleInfo().then(setInfo, () => {}); }, []);
  const open = !!info?.open;
  return (
    <section className="coupon" aria-label="ההגרלה">
      <b className="coupon-title">🎁 {info?.title || 'הגרלה בקהילה של נחמי'}</b>
      {open && info?.prize && <p className="coupon-deal">{info.prize}</p>}
      <p className="small">{open ? 'נרשמים, מקבלים קישור אישי, וכל חברה שנכנסת דרכו מוסיפה לך כרטיסים' : 'ההגרלה הבאה תיפתח כאן. שווה לחזור 💛'}</p>
      {open && <Link className="btn wide" to="/raffle">להשתתף בהגרלה ←</Link>}
      {admin && <Link className="btn ghost wide" to="/admin/raffle">🎁 ניהול ההגרלה (פתיחה, פרס, הגרלה)</Link>}
    </section>
  );
}
