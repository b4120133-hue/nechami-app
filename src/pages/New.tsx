// "✨ חדש": כל מה שעלה לאחרונה מכל הפינות, במקום אחד. החדש ביותר ראשון. כל פריט – קופסה פתוחה שהתמונה יוצאת ממנה.
import { Link } from 'react-router-dom';                            // מעבר למסך הפריט
import { TopBar } from '../components/TopBar';                   // הפס העליון
import { CardSkeleton } from '../components/ItemCard';           // כרטיס "מהבהב" בזמן טעינה
import { useCached } from '../lib/cache';                        // מיד מהזיכרון
import { getNewItems } from '../lib/api';                        // מגיע מהמסד כבר לפי הסדר
import { isNew, shownTitle, thumbUrl } from '../lib/media';      // חדש מאז הביקור הקודם? + שם + תמונה
import { previousVisit } from '../lib/visits';
import { useItemFilter } from '../lib/visible';                 // "כמו הקהל": בלי פריטים מפינות מוסתרות
import type { Item } from '../lib/types';                        // תיאור פריט

function Box({ item }: { item: Item }) {                         // פריט אחד: התמונה יוצאת מקופסה פתוחה
  const thumb = thumbUrl(item), fresh = isNew(item);             // התמונה, והאם עוד לא נראה
  return (
    <Link to={`/i/${item.id}`} className="nb"                    // לחיצה → מסך הפריט
      aria-label={[shownTitle(item.title), item.kind === 'video' && 'סרטון', fresh && 'חדש'].filter(Boolean).join(', ')}>
      <div className="nb-pic">                                    {/* התמונה, יוצאת מהקופסה */}
        {thumb ? <img src={thumb} alt="" loading="lazy" decoding="async" crossOrigin="anonymous" referrerPolicy="no-referrer" />
          : <span className="nb-text">{item.coupon_code ? item.coupon_deal ?? item.coupon_code : (item.body ?? '').slice(0, 90)}</span>} {/* פריט טקסט: תחילת הטקסט */}
        {item.kind === 'video' && <span className="play" aria-hidden />} {/* סימן נגן לסרטון */}
      </div>
      <div className="nb-box">                                    {/* הקופסה: שם הפריט עליה */}
        <span className="nb-tape" aria-hidden />                  {/* סרט הדבקה סגול */}
        <span className="nb-name">{shownTitle(item.title)}</span>
        {fresh && <span className="nb-new" aria-hidden>חדש</span>} {/* עיגול צהוב */}
      </div>
    </Link>
  );
}

export default function New() {
  const res = useCached('new', () => getNewItems());             // אותה רשימה שהבית כבר הביא
  const shown = useItemFilter();                                  // מסנן "כמו הקהל"
  const { loading, error } = res, data = res.data && shown(res.data); // רק מה שהקהל רואה
  const unseen = (data ?? []).filter((it) => isNew(it)).length;  // כמה היא עוד לא ראתה
  return (
    <>
      <TopBar title="חדש" />
      <main className="page new-page" style={{ paddingTop: 14 }}>
        {previousVisit() !== null && unseen > 0 && <p className="since">{unseen === 1 ? 'אחד חדש' : `${unseen}${unseen >= 40 ? '+' : ''} חדשים`} מאז הביקור הקודם</p>}
        {data?.length ? <div className="nb-grid">{data.map((it) => <Box key={it.id} item={it} />)}</div> /* שתי קופסאות בשורה */
          : loading ? <div className="grid">{Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}</div>
          : <p className="note">{error ? 'אין חיבור כרגע. נסו שוב בעוד רגע' : 'אין חדש מהיממה האחרונה. כל התכנים מחכים בפינות'}</p>}
      </main>
    </>
  );
}
