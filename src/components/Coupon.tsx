// קוד קופון: לחיצה אחת מעתיקה. בבית – כרטיס עם שם וקישור לפרטים; במסך הפריט – רק הקוד.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Item } from '../lib/types';

export function Coupon({ item, card = false }: { item: Item; card?: boolean }) {
  const [state, setState] = useState<'ok' | 'no' | null>(null);
  async function copy() {                                          // העתקה; דפדפן שלא מרשה → מסבירים איך
    try { await navigator.clipboard.writeText(item.coupon_code!); setState('ok'); } catch { setState('no'); }
    setTimeout(() => setState(null), 4000);
  }
  return (
    <div className="coupon">
      {card && <Link to={`/i/${item.id}`} className="coupon-title"><b>{item.title}</b>
        {item.expires_at && <small>בתוקף עד {new Date(item.expires_at).toLocaleDateString('he-IL')}</small>}</Link>}
      <button type="button" onClick={copy} aria-label={`להעתיק את הקוד ${item.coupon_code}`}><bdi>{item.coupon_code}</bdi><span>{state === 'ok' ? 'הועתק ✓' : 'להעתיק'}</span></button>
      <p className="sr-only" role="status">{state === 'ok' ? 'הקוד הועתק' : ''}</p>
      {state === 'no' && <p className="small" role="alert">לא הצלחנו להעתיק. לחיצה ארוכה על הקוד, ואז "העתקה"</p>}
    </div>
  );
}
