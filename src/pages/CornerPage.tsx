// מסך פינה: פינות-משנה (אם יש) וגלריית הפריטים, בעמודים של 24.
import { lazy, Suspense, useState, type ChangeEvent } from 'react'; // כלים של React
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';             // קריאת מזהה הפינה מהכתובת
import { TopBar } from '../components/TopBar';                  // הפס העליון
import { CardSkeleton, ItemCard } from '../components/ItemCard'; // כרטיסים
import { useCached } from '../lib/cache';                       // טעינה מהירה
import { lookOf } from '../lib/looks';
import { CornerIcon } from '../components/CornerIcon';           // האימוג'י של כל תיקייה (חזר לבקשת יודי)                           // לכל פינה פריסה משלה
import { Coupon } from '../components/Coupon';                  // קופון מסודר
import { RaffleEntry } from '../components/RaffleEntry';         // פינת הגרלות → מסך ההגרלה
import { useAuth } from '../lib/auth';                          // הנהלה?
import { keep } from '../lib/memory';                           // הקובץ שנבחר עובר למסך ההעלאה
import type { Draft } from '../lib/from-request';
import { activeCoupons } from '../lib/coupon';                  // מה שנגמר קודם – ראשון
import { getCornerItems, getCoupons } from '../lib/api';
import { shownTitle, thumbUrl } from '../lib/media';           // תמונת השער של כל מפרסם                    // קריאות למסד
import { useCorners, useItemFilter } from '../lib/visible';      // רק מה שהקהל רואה (גם במצב "כמו הקהל")
import type { Item } from '../lib/types';                       // תיאור פריט

const CardTools = lazy(() => import('../components/CardTools'));     // הכפתורים מתחת לסרטון – הקהל לא מוריד אותם
const CornerStock = lazy(() => import('../components/CornerStock')); // מה ששמור בספרייה לפינה הזו

const PAGE = 24;                                                 // כמה פריטים בכל טעינה

export default function CornerPage() {
  const { id = '' } = useParams();                               // מזהה הפינה מהכתובת
  return <Corner key={id} id={id} />;                            // פינה חדשה = מסך נקי (מתאפס לבד)
}

function Corner({ id }: { id: string }) {
  const corners = useCorners();                                  // הפינות שמותר להציג (כבר בזיכרון מהבית)
  const hidden = !!corners.all?.some((c) => c.id === id) && !corners.data?.some((c) => c.id === id); // פינה מוסתרת והמסך כמו הקהל
  const shown = useItemFilter();                                  // "כמו הקהל": רק מפורסם ובתוקף
  const corner = corners.data?.find((c) => c.id === id);         // הפינה הנוכחית
  const subs = (corners.data ?? []).filter((c) => c.parent_id === id); // פינות-משנה שלה

  const { role, asPublic } = useAuth(), admin = role === 'admin' && !asPublic; // הנהלה: מנהלים ישר מתוך הפינה
  const nav = useNavigate();
  function upload(e?: ChangeEvent<HTMLInputElement>) {           // בחרו קובץ → מסך ההעלאה, כשהפינה כבר בחורה
    const file = e?.target.files?.[0]; if (e && !file) return;   // ביטלו את הבחירה
    keep<Draft>('draft', { file, cornerId: id }); nav('/admin/upload');
  }

  const main = corner && !corner.parent_id ? corner.title : '';
  const links = main === 'נחמית' ? (corners.data ?? []).filter((c) => c.title === 'טיפים לבית' || c.title === 'טיפים של נחמי' || c.title === 'מתכונים של נחמית') : []; // בתוך נחמית: גם הטיפים והמתכונים שלה
  const LABEL: Record<string, string> = { 'טיפים לבית': 'טיפים לניקיון וסדר', 'טיפים של נחמי': 'טיפים לניקיון וסדר', 'מתכונים של נחמית': 'מתכונים קלים' };
  const ids = async () => [id];                                    // רק מה שבפינה עצמה – מה שמסודר בתיקיות נשאר בתיקיות (בלי כפילות, לבקשת יודי)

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

  const items = shown([...(first.data ?? []), ...more]);         // כל מה שנטען עד עכשיו (כמו הקהל – רק מה שגלוי)
  const hasMore = !done && (first.data?.length ?? 0) === PAGE;   // יש עוד לטעון?

  const isCoupons = /קופונ/.test(corner?.title ?? '');           // פינת הקופונים: כרטיסים רחבים ומסודרים, לא ריבועים
  const coupons = activeCoupons((useCached(isCoupons ? 'coupons' : 'no-coupons', isCoupons ? getCoupons : async () => []).data ?? []).filter((c) => isCoupons && c.corner_id === id)); // כל הקופונים בתוקף
  const isRaffle = /הגרל/.test(corner?.title ?? '');            // פינת ההגרלות: הכניסה להגרלה למעלה
  const rest = isCoupons ? items.filter((i) => !i.coupon_code) : items; // מה שאין לו קוד (תמונה, סרטון) – בגלריה כרגיל

  const parentTitle = corners.data?.find((c) => c.id === corner?.parent_id)?.title; // פינת-משנה נראית כמו הפינה שמעליה
  const look = lookOf(corner?.title ?? '', parentTitle);         // הפריסה של הפינה הזו
  const paper = look === 'paper';                                 // המפרסמים: עיתון על שמנת
  const covers = useCached(paper && subs.length ? `covers:${id}` : 'no-covers', async () => paper && subs.length ? getCornerItems(subs.map((s) => s.id), 0, 100) : []).data ?? []; // פריט אחרון של כל מפרסם = תמונת השער
  const cover = (cid: string) => covers.find((it) => it.corner_id === cid && thumbUrl(it)); // הראשון שיש לו תמונה

  if (admin && corner?.title === 'זמני שבת') return <Navigate to="/admin/shabbat" replace />; // פינת זמני שבת = הכלי להכין ולהעלות לסטטוס
  if (hidden) return (<><TopBar title="" /><p className="note">הפינה לא נמצאה</p></>); // כמו הקהל: פינה מוסתרת – כאילו אינה

  return (
    <>
      <TopBar title={(paper ? parentTitle : undefined) ?? corner?.title ?? '…'} /> {/* שם הפינה (בעיתון – שם הפינה שמעליה, והשם עצמו גדול למטה) */}
      <main className={'page look-' + look}>
        {paper && corner && <h2 className="pp-head">{corner.title === 'מפרסמים' ? '📣 ' : ''}{corner.title}</h2>} {/* כותרת גדולה בין שני קווים */}
        {paper && subs.length > 0 && (                                // המפרסמים: הראשון גדול, השאר בשני טורים
          <nav className="pp-grid" aria-label="המפרסמים">
            {subs.map((s) => { const c = cover(s.id); return (
              <Link key={s.id} to={`/c/${s.id}`} className="pp-item">  {/* כניסה למפרסם */}
                <span className="pp-name">{s.title}</span>            {/* שם המפרסם מעל התמונה */}
                {c ? <img src={thumbUrl(c)!} alt={shownTitle(c.title)} loading="lazy" decoding="async" crossOrigin="anonymous" referrerPolicy="no-referrer" />
                  : <span className="pp-empty" aria-hidden>{s.icon ?? '📣'}</span>} {/* עוד אין תמונה */}
              </Link>); })}
          </nav>
        )}
        {!paper && subs.length + links.length > 0 && (                          // פינות-משנה, אם יש (בעיתון – למעלה)
          <nav className="corners" style={{ margin: '14px 0' }} aria-label="פינות-משנה">
            {[...links, ...subs].map((s) => (
              <Link key={s.id} to={`/c/${s.id}`} className="corner"> {/* כניסה לפינת-משנה */}
                <CornerIcon c={s} />{links.length ? LABEL[s.title] ?? s.title : s.title}
              </Link>
            ))}
          </nav>
        )}

        {admin && corner && (isCoupons                            /* הנהלה: להעלות ישר לפינה הזו */
          ? <button className="btn wide" style={{ marginTop: 14 }} onClick={() => upload()}>להוסיף קופון</button>
          : <div className="add"><label className="btn wide">להעלות לפינה הזו<input className="sr-only" type="file" accept="video/*,image/*,application/pdf" onChange={upload} /></label>
              <button className="link" onClick={() => upload()}>או טקסט / קישור</button></div>)}

        {look === 'lost' && (                                     // השבת אבידה: שני כפתורים גדולים לטפסים
          <div className="big-two"><Link to="/publish/lost">איבדתי משהו</Link><Link to="/publish/found">מצאתי משהו</Link></div>)}

        {admin && /פרסומים/.test(corner?.title ?? '') && (         // פינת הפרסומים: קישור לסטטוס שסופר לחיצות
          <Link className="btn ghost wide" style={{ marginTop: 10 }} to="/admin/wa-link">קישור לסטטוס (וואטסאפ שסופר לחיצות)</Link>)}

        {isRaffle && <RaffleEntry admin={admin} />}
        {coupons.map((c) => <div key={c.id}><Coupon item={c} card />{admin && <Suspense fallback={null}><CardTools item={c} /></Suspense>}</div>)}  {/* הקופונים */}

        {!first.data && first.loading ? (                         // טעינה ראשונה
          <div className="grid" style={{ marginTop: 14 }}>{Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}</div>
        ) : rest.length ? (
          <div className="grid" style={{ marginTop: 14 }}>{rest.map((it) => admin ? <div key={it.id}><ItemCard item={it} /><Suspense fallback={null}><CardTools item={it} /></Suspense></div> : <ItemCard key={it.id} item={it} />)}</div> // הגלריה
        ) : !coupons.length && !isRaffle && !subs.length && !links.length && ( // יש תיקיות – לא כותבים 'אין תכנים'
          <p className="note">עוד אין כאן תכנים. בקרוב</p>     // פינה ריקה
        )}

        {hasMore && (
          <button className="btn ghost wide" style={{ marginTop: 16 }} onClick={loadMore} disabled={busy}> {/* טעינת עוד */}
            {busy ? 'טוען…' : moreErr ? 'לא נטען. לנסות שוב' : 'להציג עוד'}
          </button>
        )}
        {moreErr && <p className="err" role="alert">לא הצלחנו לטעון עוד. בודקים שיש אינטרנט ולוחצים שוב</p>}
        {admin && corner && <Suspense fallback={null}><CornerStock ids={[id, ...subs.map((s) => s.id)]} /></Suspense>} {/* מה שעוד לא בקהילה */}
      </main>
    </>
  );
}
