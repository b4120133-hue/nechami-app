// כרטיס של פריט אחד בגלריה: תמונה, כותרת, ו"חדש" אם צריך.
import { Link } from 'react-router-dom';                   // מעבר בין מסכים בלי לטעון מחדש
import type { Item } from '../lib/types';                  // תיאור פריט
import { isNew, thumbUrl } from '../lib/media';            // תמונה ממוזערת + בדיקת "חדש"

export function ItemCard({ item }: { item: Item }) {
  const thumb = thumbUrl(item);                            // כתובת התמונה (אם יש)
  return (
    <Link to={`/i/${item.id}`} className="card"                          // לחיצה → מסך הפריט
      aria-label={[item.title, item.kind === 'video' && 'סרטון', isNew(item) && 'חדש'].filter(Boolean).join(', ')}> {/* קורא מסך שומע גם "סרטון" ו"חדש" */}
      {thumb ? (
        <div className="thumb">                                           {/* מסגרת בגודל קבוע = בלי קפיצות */}
          <img src={thumb} alt="" loading="lazy" decoding="async" crossOrigin="anonymous" referrerPolicy="no-referrer" /> {/* נטענת רק כשמגיעה למסך; crossOrigin = ה-SW יכול לשמור אותה לפעם הבאה ובלי רשת; בלי "הגעתי מ…" – גוגל מגבילה תמונות דרייב לפי האתר המפנה (נבדק: 429) */}
          {isNew(item) && <span className="badge">חדש</span>}            {/* תגית "חדש" לשבוע */}
          {item.kind === 'video' && <span className="play" aria-hidden>▶</span>} {/* סימן נגן לסרטון */}
        </div>
      ) : (
        <div className="thumb text">{item.coupon_code ? `🎟️ ${item.coupon_deal ?? item.coupon_code}` : (item.body ?? '').slice(0, 90)}</div>  // פריט טקסט: תחילת הטקסט במקום תמונה
      )}
      <div className="title">{item.title}</div>                           {/* כותרת */}
    </Link>
  );
}

export function CardSkeleton() {                                          // כרטיס "מהבהב" בזמן טעינה
  return <div className="card"><div className="thumb skeleton" /><div className="title">&nbsp;</div></div>;
}
