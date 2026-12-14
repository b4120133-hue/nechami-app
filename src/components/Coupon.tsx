// קופון אחד, תמיד באותו סדר: החנות, ההנחה, הקוד (לחיצה מעתיקה), לחנות, ועד מתי.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { safeUrl } from '../lib/url';                              // רק כתובות אינטרנט רגילות
import type { Item } from '../lib/types';

export function Coupon({ item, card = false, small = false }: { item: Item; card?: boolean; small?: boolean }) { // card = ברשימה (השם פותח את מסך הקופון); small = בבית: קצר, בלי תנאים ובלי כפתור חנות
  const [state, setState] = useState<'ok' | 'no' | null>(null);
  const shop = safeUrl(item.url), store = item.coupon_store || item.title; // אין חנות נפרדת → השם כולו
  async function copy() {                                          // העתקה; דפדפן שלא מרשה → מסבירים איך
    try { await navigator.clipboard.writeText(item.coupon_code!); setState('ok'); } catch { setState('no'); }
    setTimeout(() => setState(null), 4000);
  }
  return (
    <article className="coupon">
      {card ? <Link to={`/i/${item.id}`} className="coupon-title">{small && '🎟️ '}{store}</Link> : <b className="coupon-title">{store}</b>}
      {item.coupon_deal && <p className="coupon-deal">{item.coupon_deal}</p>}
      <button type="button" onClick={copy} aria-label={`להעתיק את הקוד ${item.coupon_code}`}><bdi>{item.coupon_code}</bdi><span>{state === 'ok' ? 'הועתק ✓' : 'להעתיק'}</span></button>
      <p className="sr-only" role="status">{state === 'ok' ? 'הקוד הועתק' : ''}</p>
      {state === 'no' && <p className="small" role="alert">לא הצלחנו להעתיק. לחיצה ארוכה על הקוד, ואז "העתקה"</p>}
      {shop && !small && <a className="btn ghost wide" href={shop} target="_blank" rel="noopener" aria-label={`לחנות: ${store}`}>לחנות ←</a>}
      {card && !small && item.body && <p className="small">{item.body}</p>}        {/* תנאים (במסך הקופון הם מוצגים ממילא) */}
      {item.expires_at && <small>בתוקף עד {new Date(item.expires_at).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' })}</small>}
    </article>
  );
}
