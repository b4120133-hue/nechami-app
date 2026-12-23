// "השמורים שלי": כל מה שסימנו בו לב בטלפון הזה. בלי התחברות.
import { TopBar } from '../components/TopBar';                   // הפס העליון
import { CardSkeleton, ItemCard } from '../components/ItemCard'; // כרטיסים
import { useCached } from '../lib/cache';                        // מיד מהזיכרון
import { getItemsByIds } from '../lib/api';
import { likedIds } from '../lib/likes';                         // מה סימנתי
import { useItemFilter } from '../lib/visible';                 // "כמו הקהל": בלי פריטים מפינות מוסתרות

export default function Liked() {
  const ids = likedIds().reverse();                              // האחרון שסומן – ראשון
  const { data, loading, error } = useCached('liked-items', () => getItemsByIds(ids)); // הפריטים (רק מה שעדיין בקהילה)
  const shown = useItemFilter();                                  // מסנן "כמו הקהל"
  const list = shown(ids.flatMap((id) => data?.find((i) => i.id === id) ?? [])); // לפי הסדר; לב שבוטל – לא מופיע
  return (
    <>
      <TopBar title="השמורים שלי" />
      <main className="page" style={{ paddingTop: 14 }}>
        {!ids.length ? <p className="note">עוד אין כאן כלום<small>לוחצים "אהבתי" על סרטון או מתכון, והוא נשמר כאן</small></p>
          : list.length ? <div className="grid">{list.map((i) => <ItemCard key={i.id} item={i} />)}</div>
          : loading ? <div className="grid"><CardSkeleton /><CardSkeleton /></div>
          : <p className="note">{error ? 'אין חיבור כרגע. נסו שוב בעוד רגע' : 'מה ששמרתם כבר לא מוצג בקהילה'}</p>}
      </main>
    </>
  );
}
