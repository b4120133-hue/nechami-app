// "✨ חדש": כל מה שעלה לאחרונה מכל הפינות, במקום אחד. החדש ביותר ראשון. כל פריט – כרטיס רגיל, כמו בפינות.
import { TopBar } from '../components/TopBar';                   // הפס העליון
import { CardSkeleton, ItemCard } from '../components/ItemCard'; // כרטיס רגיל (כמו בפינות) + כרטיס "מהבהב" בזמן טעינה
import { useCached } from '../lib/cache';                        // מיד מהזיכרון
import { getNewItems } from '../lib/api';                        // מגיע מהמסד כבר לפי הסדר
import { isNew } from '../lib/media';                            // חדש מאז הביקור הקודם?
import { previousVisit } from '../lib/visits';
import { useItemFilter } from '../lib/visible';                 // "כמו הקהל": בלי פריטים מפינות מוסתרות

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
        {data?.length ? <div className="grid">{data.map((it) => <ItemCard key={it.id} item={it} />)}</div> /* כרטיסים רגילים כמו בפינות (29.12: הקופסאות כיסו את התמונה – הוסרו) */
          : loading ? <div className="grid">{Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}</div>
          : <p className="note">{error ? 'אין חיבור כרגע. נסו שוב בעוד רגע' : 'אין חדש מהיממה האחרונה. כל התכנים מחכים בפינות'}</p>}
      </main>
    </>
  );
}
