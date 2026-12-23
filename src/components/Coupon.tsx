// קופון אחד, תמיד באותו סדר: החנות, ההנחה, הקוד (לחיצה מעתיקה), לחנות, ועד מתי.
import { useState } from 'react';
import type { MouseEvent } from 'react';                              // סוג אירוע הלחיצה
import { Link, useNavigate } from 'react-router-dom';                 // קישור + מעבר למסך הקופון
import { safeUrl, viaNechami } from '../lib/url';
import { isWhatsapp } from '../lib/coupon';                       // קישור לוואטסאפ של העסק
import { MediaView } from './MediaView';                         // כרטיס קופון בתבנית – התמונה המלאה
import { shownTitle, thumbUrl } from '../lib/media';                          // הלוגו                  // רק כתובות אינטרנט רגילות, ועם סימון "הגיעו מנחמי"
import type { Item } from '../lib/types';

export function Coupon({ item, card = false }: { item: Item; card?: boolean }) { // card = ברשימה (לחיצה על הכרטיס פותחת את מסך הקופון; "להעתיק" רק מעתיק)
  const [state, setState] = useState<'ok' | 'no' | null>(null);
  const navigate = useNavigate();                                  // מעבר למסך הקופון בלחיצה על הכרטיס
  function openCard(e: MouseEvent<HTMLElement>) {                  // ברשימה: לחיצה בכל מקום בכרטיס פותחת את הקופון הזה
    if (!card) return;                                             // במסך הקופון עצמו – אין לאן לעבור
    if ((e.target as HTMLElement).closest('a, button, input, select, textarea, video, iframe, [role=button]')) return; // להעתיק / לשתף / לחנות – עושים רק את שלהם
    if (window.getSelection()?.toString()) return;                 // סימנו טקסט (למשל את הקוד) – לא עוברים
    navigate(`/i/${item.id}`);                                     // פותחים את הקופון הספציפי (המקלדת משתמשת בקישור של השם)
  }
  const shop = safeUrl(item.url) && viaNechami(item.url!, item.coupon_code), store = item.coupon_store || shownTitle(item.title); // אין חנות נפרדת → השם כולו
  async function copy() {                                          // העתקה; דפדפן שלא מרשה → מסבירים איך
    try { await navigator.clipboard.writeText(item.coupon_code!); setState('ok'); } catch { setState('no'); }
    setTimeout(() => setState(null), 4000);
  }
  const link = `${location.origin}${import.meta.env.BASE_URL}#/i/${item.id}`; // הקישור לקופון הזה באפליקציה
  const msg = `🎟️ ${store}${item.coupon_deal ? ' – ' + item.coupon_deal : ''}\nקוד קופון: ${item.coupon_code}\nכל הפרטים בקהילה של נחמי:\n${link}`; // ההודעה לסטטוס / לחברה
  async function share() {                                         // שיתוף: בטלפון – חלון השיתוף (סטטוס, קבוצה); במחשב – וואטסאפ
    if (navigator.share) { try { await navigator.share({ text: msg }); } catch { /* ביטלה */ } return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  }
  const full = card && item.kind === 'image' && !!item.storage_path;   // קופון שהוא כרטיס בתבנית (תמונה) – ברשימה מציגים את הכרטיס כולו
  const logo = full ? null : thumbUrl(item), wa = isWhatsapp(item.url);           // לוגו; וואטסאפ או אתר
  return (
    <article className={'coupon' + (card ? ' coupon-card' : '')} onClick={openCard}> {/* ברשימה: כל הכרטיס לחיץ (העכבר/האצבע); המקלדת – דרך הקישור של השם */}
      <div className="coupon-main">                                  {/* החלק העליון: העסק, ההנחה והתנאים */}
      {full && <MediaView item={item} small />}                       {/* הכרטיס המלא (במסך הקופון עצמו הוא כבר מוצג למעלה) */}
      {logo && <img src={logo} alt={`הלוגו של ${store}`} className="coupon-logo" loading="lazy" />} {/* הלוגו של העסק */}
      {card ? <Link to={`/i/${item.id}`} className="coupon-title">{store}</Link> : <b className="coupon-title">{store}</b>}
      {item.coupon_deal && <p className={'coupon-deal' + (/%/.test(item.coupon_deal) && item.coupon_deal.length < 16 ? ' big' : '')}>{item.coupon_deal}</p>}
      {card && item.body && <p className="small">{item.body}</p>}        {/* תנאים (במסך הקופון הם מוצגים ממילא) */}
      {item.expires_at && <small>בתוקף עד {new Date(item.expires_at).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' })}</small>}
      <div className="coupon-links">
      {shop && <a className="coupon-link" href={shop} target="_blank" rel="noopener" aria-label={wa ? `לוואטסאפ של ${store}` : `לחנות: ${store}`}
        onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(item.coupon_code!).catch(() => {}); }}>{wa ? 'לוואטסאפ של העסק' : 'לחנות (הקוד מועתק)'}</a>} {/* בדרך לחנות הקוד כבר מועתק – רק להדביק בקופה */}
      <button type="button" className="coupon-link" onClick={(e) => { e.stopPropagation(); share(); }} aria-label={`לשתף את הקופון: ${store}`}>לשתף את הקופון</button> {/* קישור שמגיע ישר לקופון */}
      </div>
      </div>
      <button type="button" className="coupon-code" onClick={(e) => { e.stopPropagation(); copy(); }}aria-label={`להעתיק את הקוד ${item.coupon_code}`}><bdi>{item.coupon_code}</bdi><span>{state === 'ok' ? 'הועתק ✓' : 'להעתיק'}</span></button>
      <p className="sr-only" role="status">{state === 'ok' ? 'הקוד הועתק' : ''}</p>
      {state === 'no' && <p className="small" role="alert">לא הצלחנו להעתיק. לחיצה ארוכה על הקוד, ואז "העתקה"</p>}
    </article>
  );
}
