// מסך הבית: חיפוש, "חדש השבוע", וכל הפינות – הכול במסך אחד, בלי מסכי ביניים.
import { lazy, Suspense, useMemo, useState } from 'react';                       // כלים של React
import { Link } from 'react-router-dom';                         // קישורים בין מסכים
import { TopBar } from '../components/TopBar';                   // הפס העליון
import { CardSkeleton, ItemCard } from '../components/ItemCard'; // כרטיסי פריטים
import { useCached } from '../lib/cache';                        // טעינה מהירה עם זיכרון
import { getCorners, getNewItems, searchItems } from '../lib/api'; // קריאות למסד
import { useAuth } from '../lib/auth';                           // מי מחובר
import { useDebounced } from '../lib/useDebounced';              // מחכה שיסיימו להקליד
import { InstallButton } from '../components/InstallButton';     // "📲 להוריד לטלפון"
import { PushButton } from '../components/PushButton';           // "🔔 לקבל התראה"
import { VideoOfDay } from '../components/VideoOfDay';           // "🎬 סרטון היום"
import { isNew } from '../lib/media';                            // האם פריט חדש (מאז הביקור הקודם)
import { previousVisit } from '../lib/visits';                   // מתי היה הביקור הקודם

const MissingClients = lazy(() => import('../components/MissingClients')); // השלמת לקוחות – רק לצוות מורשה, הקהל לא מוריד את זה

export default function Home() {
  const { role, name, canCrm, asPublic } = useAuth();                         // מורשה ללקוחות?
  const corners = useCached('corners', getCorners);              // הפינות (מוצגות מיד מהזיכרון)
  const fresh = useCached('new', () => getNewItems(12));          // 12 הפריטים החדשים
  const [q, setQ] = useState('');                                 // מה שהוקלד בחיפוש
  const term = useDebounced(q, 300);                              // החיפוש רץ רק אחרי הפסקה קצרה בהקלדה
  const results = useCached(`s:${term}`, () => searchItems(term)); // תוצאות החיפוש

  const top = useMemo(                                            // רק פינות ראשיות (בלי פינות-משנה)
    () => (corners.data ?? []).filter((c) => !c.parent_id),
    [corners.data],
  );
  const searching = term.trim().length >= 2;                      // האם מציגים תוצאות חיפוש
  const unseen = (fresh.data ?? []).filter((it) => isNew(it));    // מה שחדש בשבילה
  const parent = new Map((corners.data ?? []).map((c) => [c.id, c.parent_id ?? c.id])); // פינת-משנה → הפינה הראשית שלה
  const newCorners = new Set(unseen.map((it) => (it.corner_id && parent.get(it.corner_id)) || it.corner_id)); // פינות עם משהו חדש
  const since = previousVisit() !== null && unseen.length > 0;    // לא פעם ראשונה, ויש חדש

  return (
    <>
      <TopBar title="הקהילה של נחמי" back={false} />             {/* בבית אין כפתור חזרה */}
      <main className="page">
        <input
          className="search" type="search" value={q}              // שדה חיפוש
          onChange={(e) => setQ(e.target.value)}                  // מעדכן בכל הקלדה
          placeholder="🔍 מה מחפשים? מתכון, קופון, שידוך…"        // רמז
          aria-label="חיפוש בכל האפליקציה"
          enterKeyHint="search"                                   // במקלדת של הטלפון: כפתור "חיפוש"
        />
        <p className="sr-only" role="status">{searching && results.data ? `נמצאו ${results.data.length} תוצאות` : ''}</p> {/* קורא מסך שומע כמה נמצאו */}

        {searching ? (                                            // ----- מצב חיפוש -----
          <section>
            <h2 className="section-title">תוצאות</h2>
            {results.data?.length ? (
              <div className="grid">{results.data.map((it) => <ItemCard key={it.id} item={it} />)}</div> // התוצאות
            ) : (
              <p className="note">{results.loading ? 'מחפש…' : 'לא נמצא. נסו מילה אחרת'}</p>              // אין תוצאות
            )}
          </section>
        ) : (                                                     // ----- מצב רגיל -----
          <>
            {canCrm && name === 'נחמי' && !asPublic && <Suspense fallback={null}><MissingClients /></Suspense>} {/* העברת הלקוחות, פעם אחת: רק בחשבון של נחמי (השם במסך הצוות), לא אצל שאר הצוות ולא אצל הקהל */}
            {role === 'admin' && !asPublic && <Link to="/admin/today" className="btn wide" style={{ marginTop: 14 }}>☀️ היום שלי</Link>} {/* נחמי: מה מחכה לי */}
            <InstallButton />                                     {/* התקנה כאפליקציה – לכל מי שנכנס */}
            {(fresh.data?.length ?? 0) > 0 && (                   // "חדש השבוע" – רק אם יש משהו
              <section>
                <h2 className="section-title">✨ חדש{since && <span className="since">{unseen.length === 1 ? 'אחד חדש' : `${unseen.length}${unseen.length >= 12 ? '+' : ''} חדשים`} מאז הביקור הקודם</span>}</h2>
                <div className="strip">{fresh.data!.map((it) => <ItemCard key={it.id} item={it} />)}</div> {/* שורה נגללת לצד */}
              </section>
            )}
            {!fresh.data && fresh.loading && (                    // טעינה ראשונה – כרטיסים מהבהבים
              <section>                                           {/* אותו מבנה כמו למעלה (עם הכותרת) – כדי שהמסך לא יקפוץ כשהפריטים מגיעים */}
                <h2 className="section-title">✨ חדש</h2>
                <div className="strip"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
              </section>
            )}

            <VideoOfDay />                                        {/* סרטון היום */}

            <PushButton />                                        {/* התראות לטלפון */}

            <h2 className="section-title">הפינות</h2>
            <nav className="corners" aria-label="פינות">
              {top.map((c) => (
                <Link key={c.id} to={`/c/${c.id}`} className="corner"> {/* לחיצה → הפינה */}
                  <span className="ico" aria-hidden>{c.icon ?? '📁'}</span> {/* אייקון */}
                  {c.title}                                                 {/* שם הפינה */}
                  {newCorners.has(c.id) && <span className="dot" role="img" aria-label="יש חדש" />} {/* נקודה = יש כאן משהו חדש */}
                </Link>
              ))}
            </nav>
            {corners.error && !corners.data && <p className="note">אין חיבור כרגע. נסו שוב בעוד רגע</p>} {/* תקלה ואין גיבוי */}

            <h2 className="section-title">רוצים לפרסם?</h2>
            <Link to="/publish" className="btn wide">📣 פרסום בקהילה</Link>  {/* כל הטפסים */}
          </>
        )}
      </main>
    </>
  );
}
