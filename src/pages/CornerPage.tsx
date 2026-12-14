// מסך פינה: פינות-משנה (אם יש) וגלריית הפריטים, בעמודים של 24.
import { useState } from 'react';                               // כלים של React
import { Link, useParams } from 'react-router-dom';             // קריאת מזהה הפינה מהכתובת
import { TopBar } from '../components/TopBar';                  // הפס העליון
import { CardSkeleton, ItemCard } from '../components/ItemCard'; // כרטיסים
import { useCached } from '../lib/cache';                       // טעינה מהירה
import { CornerIcon } from '../components/CornerIcon';           // אייקון, או התמונה של נחמית
import { Coupon } from '../components/Coupon';                  // קופון מסודר
import { activeCoupons } from '../lib/coupon';                  // מה שנגמר קודם – ראשון
import { getCornerItems, getCorners, getCoupons } from '../lib/api';        // קריאות למסד
import type { Item } from '../lib/types';                       // תיאור פריט

const PAGE = 24;                                                 // כמה פריטים בכל טעינה

export default function CornerPage() {
  const { id = '' } = useParams();                               // מזהה הפינה מהכתובת
  return <Corner key={id} id={id} />;                            // פינה חדשה = מסך נקי (מתאפס לבד)
}

function Corner({ id }: { id: string }) {
  const corners = useCached('corners', getCorners);              // כל הפינות (כבר בזיכרון מהבית)
  const corner = corners.data?.find((c) => c.id === id);         // הפינה הנוכחית
  const subs = (corners.data ?? []).filter((c) => c.parent_id === id); // פינות-משנה שלה

  const main = corner && !corner.parent_id ? corner.title : '';
  const links = main === 'נחמית' ? (corners.data ?? []).filter((c) => c.title === 'טיפים לבית' || c.title === 'מתכונים של נחמית') : []; // בתוך נחמית: גם הטיפים והמתכונים שלה
  const LABEL: Record<string, string> = { 'טיפים לבית': 'טיפים לניקיון וסדר', 'מתכונים של נחמית': 'מתכונים קלים' };
  const ids = async () => { const all = corners.data ?? await getCorners(); return [id, ...all.filter((c) => c.parent_id === id).map((c) => c.id)]; }; // הפינה וכל מה שבתוכה

  const first = useCached(`c:${id}`, async () => getCornerItems(await ids(), 0, PAGE)); // עמוד ראשון (מיידי מהזיכרון)
  const [more, setMore] = useState<Item[]>([]);                  // עמודים נוספים שנטענו
  const [page, setPage] = useState(1);                           // העמוד הבא לטעינה
  const [done, setDone] = useState(false);                       // האם נגמרו הפריטים
  const [busy, setBusy] = useState(false);                       // האם טוען עכשיו
  const [moreErr, setMoreErr] = useState(false);                 // "עוד" נכשל (אין רשת)

  async function loadMore() {                                    // "עוד"
    setBusy(true); setMoreErr(false);                            // מסמן טעינה
    try {
      const next = await getCornerItems(await ids(), page, PAGE);         // מביא את העמוד הבא
      setMore((m) => [...m, ...next]);                           // מוסיף לרשימה
      setPage((p) => p + 1);                                     // מתקדם עמוד
      if (next.length < PAGE) setDone(true);                     // פחות מעמוד מלא = הגענו לסוף
    } catch { setMoreErr(true); }                                // נכשל → הודעה, ואפשר ללחוץ שוב
    finally { setBusy(false); }                                // סיום טעינה
  }

  const items = [...(first.data ?? []), ...more];                // כל מה שנטען עד עכשיו
  const hasMore = !done && (first.data?.length ?? 0) === PAGE;   // יש עוד לטעון?

  const isCoupons = /קופונ/.test(corner?.title ?? '');           // פינת הקופונים: כרטיסים רחבים ומסודרים, לא ריבועים
  const coupons = activeCoupons((useCached(isCoupons ? 'coupons' : 'no-coupons', isCoupons ? getCoupons : async () => []).data ?? []).filter((c) => isCoupons && c.corner_id === id)); // כל הקופונים בתוקף
  const rest = isCoupons ? items.filter((i) => !i.coupon_code) : items; // מה שאין לו קוד (תמונה, סרטון) – בגלריה כרגיל

  return (
    <>
      <TopBar title={corner ? `${corner.icon ?? ''} ${corner.title}` : '…'} /> {/* שם הפינה */}
      <main className="page">
        {subs.length + links.length > 0 && (                                     // פינות-משנה, אם יש
          <nav className="corners" style={{ margin: '14px 0' }} aria-label="פינות-משנה">
            {[...links, ...subs].map((s) => (
              <Link key={s.id} to={`/c/${s.id}`} className="corner"> {/* כניסה לפינת-משנה */}
                <CornerIcon c={s} />{links.length ? LABEL[s.title] ?? s.title : s.title}
              </Link>
            ))}
          </nav>
        )}

        {coupons.map((c) => <Coupon key={c.id} item={c} card />)}  {/* הקופונים */}

        {!first.data && first.loading ? (                         // טעינה ראשונה
          <div className="grid" style={{ marginTop: 14 }}>{Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}</div>
        ) : rest.length ? (
          <div className="grid" style={{ marginTop: 14 }}>{rest.map((it) => <ItemCard key={it.id} item={it} />)}</div> // הגלריה
        ) : !coupons.length && (
          <p className="note">עוד אין כאן תכנים. בקרוב 💛</p>     // פינה ריקה
        )}

        {hasMore && (
          <button className="btn ghost wide" style={{ marginTop: 16 }} onClick={loadMore} disabled={busy}> {/* טעינת עוד */}
            {busy ? 'טוען…' : moreErr ? 'לא נטען. לנסות שוב' : 'להציג עוד'}
          </button>
        )}
        {moreErr && <p className="err" role="alert">לא הצלחנו לטעון עוד. בודקים שיש אינטרנט ולוחצים שוב</p>}
      </main>
    </>
  );
}
