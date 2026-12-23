// מסך הבית: חיפוש וכל הפינות, מחולקות לפי נושא. מה שחדש – בפינה אחת "חדש" (src/pages/New.tsx).
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';                       // כלים של React
import { Link, useNavigate } from 'react-router-dom';            // קישורים בין מסכים
import { inApp, takeAfterInstall } from '../lib/install';          // פתיחה ראשונה מהאפליקציה
import { TopBar } from '../components/TopBar';
import { CornerIcon } from '../components/CornerIcon';           // האימוג'י של הפינה (חזר לבקשת יודי)                   // הפס העליון
import { ItemCard } from '../components/ItemCard';               // כרטיסי פריטים (בחיפוש)
import { useCached } from '../lib/cache';                        // טעינה מהירה עם זיכרון
import { getNewItems, searchItems } from '../lib/api'; // קריאות למסד
import { useCorners, useItemFilter } from '../lib/visible';      // רק מה שמותר להציג (גם במצב "כמו הקהל")
import { useAuth } from '../lib/auth';                           // מי מחובר
import { useDebounced } from '../lib/useDebounced';              // מחכה שיסיימו להקליד
import { InstallButton } from '../components/InstallButton';     // "📲 להוריד לטלפון"
import { PushButton } from '../components/PushButton';           // "🔔 לקבל התראה"
import { VideoOfDay } from '../components/VideoOfDay';           // "🎬 סרטון היום"
import { isNew } from '../lib/media';                            // האם פריט חדש (מאז הביקור הקודם)
import { previousVisit } from '../lib/visits';                   // מתי היה הביקור הקודם
import { PRAYER_LINK } from '../components/PrayerPopup';         // הקישור לטופס השמות

import { groupCorners } from '../lib/groups';                    // איזו פינה ליד איזו

const MissingClients = lazy(() => import('../components/MissingClients')); // השלמת לקוחות – רק לצוות מורשה, הקהל לא מוריד את זה

export default function Home() {
  const { role, name, canCrm, asPublic } = useAuth();                         // מורשה ללקוחות?
  const go = useNavigate();                                       // מעבר מסך
  useEffect(() => {                                               // הורידו את האפליקציה בשביל טופס → פותחים אותו ישר
    if (!inApp()) return;                                         // רק מתוך האפליקציה
    const p = takeAfterInstall(); if (p) go(p);                   // פעם אחת
  }, [go]);
  const corners = useCorners();                                  // הפינות (מוצגות מיד מהזיכרון; כמו הקהל – רק הגלויות)
  const shown = useItemFilter();                                  // "כמו הקהל": בלי פריטים מפינות מוסתרות
  const fresh = useCached('new', () => getNewItems());            // הפריטים החדשים
  const [q, setQ] = useState('');                                 // מה שהוקלד בחיפוש
  const term = useDebounced(q, 300);                              // החיפוש רץ רק אחרי הפסקה קצרה בהקלדה
  const results = useCached(`s:${term}`, () => searchItems(term)); // תוצאות החיפוש

  const top = useMemo(                                            // רק פינות ראשיות (בלי פינות-משנה)
    () => (corners.data ?? []).filter((c) => !c.parent_id && c.is_public !== false), // בדף הבית רק פינות גלויות לקהל; המוסתרות נשארות בתפריט ובספרייה
    [corners.data],
  );
  const searching = term.trim().length >= 2;                      // האם מציגים תוצאות חיפוש
  const unseen = shown(fresh.data ?? []).filter((it) => isNew(it));    // מה שחדש בשבילה
  const parent = new Map((corners.data ?? []).map((c) => [c.id, c.parent_id ?? c.id])); // פינת-משנה → הפינה הראשית שלה
  const newCorners = new Set(unseen.map((it) => (it.corner_id && parent.get(it.corner_id)) || it.corner_id)); // פינות עם משהו חדש
  const since = previousVisit() !== null ? unseen.length : 0;     // כמה נוספו מאז הביקור הקודם (פעם ראשונה – לא סופרים)

  return (
    <>
      <TopBar title="הקהילה של נחמי" back={false} />             {/* בבית אין כפתור חזרה */}
      <main className="page">
        <input
          className="search" type="search" value={q}              // שדה חיפוש
          onChange={(e) => setQ(e.target.value)}                  // מעדכן בכל הקלדה
          placeholder="מה מחפשים? מתכון, קופון, שידוך…"        // רמז
          aria-label="חיפוש בכל האפליקציה"
          enterKeyHint="search"                                   // במקלדת של הטלפון: כפתור "חיפוש"
        />
        <p className="sr-only" role="status">{searching && results.data ? `נמצאו ${shown(results.data).length} תוצאות` : ''}</p> {/* קורא מסך שומע כמה נמצאו */}

        {searching ? (                                            // ----- מצב חיפוש -----
          <section>
            <h2 className="section-title">תוצאות</h2>
            {shown(results.data ?? []).length ? (
              <div className="grid">{shown(results.data ?? []).map((it) => <ItemCard key={it.id} item={it} />)}</div> // התוצאות (כמו הקהל – רק מה שגלוי)
            ) : (
              <p className="note">{results.loading ? 'מחפש…' : 'לא נמצא. נסו מילה אחרת'}</p>              // אין תוצאות
            )}
            {role === 'admin' && !asPublic && <Link to={`/admin/library?q=${encodeURIComponent(term.trim())}`} className="btn ghost wide" style={{ marginTop: 14 }}>לחפש גם במה שעוד לא בקהילה</Link>} {/* הנהלה */}
          </section>
        ) : (                                                     // ----- מצב רגיל -----
          <>
            {canCrm && name === 'נחמי' && !asPublic && <Suspense fallback={null}><MissingClients /></Suspense>} {/* העברת הלקוחות, פעם אחת: רק בחשבון של נחמי (השם במסך הצוות), לא אצל שאר הצוות ולא אצל הקהל */}
            {role === 'admin' && !asPublic && <Link to="/admin/today" className="btn wide" style={{ marginTop: 14 }}>היום שלי</Link>} {/* נחמי: מה מחכה לי */}
            <Link to={PRAYER_LINK} className="prayer-card">        {/* שמות לתפילה – בולט, בראש הבית */}
              <b>שמות לתפילה</b><small>נחמי מתפללת בקברי צדיקים על השמות שלכם</small>
            </Link>
            <InstallButton />                                     {/* התקנה כאפליקציה – לכל מי שנכנס */}
            <nav aria-label="פינות">
              {groupCorners(top).map((g, n) => (                  // קבוצה = כותרת קטנה ומתחתיה הפינות שקשורות זו לזו
                <section key={g.name}>
                  <h2 className="section-title">{g.name}</h2>
                  <div className="corners">                       {/* שני כפתורים בשורה */}
                  {n === 0 && (corners.data || corners.error) && ( // הפינה הראשונה: כל מה שחדש
                    <Link to="/new" className="corner">חדש
                      {since > 0 && <span className="count" aria-label={`${since} חדשים מאז הביקור הקודם`} role="img">{since >= 40 ? '40+' : since}</span>}</Link>
                  )}
                  {g.list.map((c) => (
                    <Link key={c.id} to={`/c/${c.id}`} className="corner"> {/* לחיצה → הפינה */}
                      <CornerIcon c={c} />                                       {/* האימוג'י של הפינה */}
                      {c.title}                                                 {/* שם הפינה */}
                      {newCorners.has(c.id) && <span className="dot" role="img" aria-label="יש חדש" />} {/* נקודה = יש כאן משהו חדש */}
                    </Link>
                  ))}
                  {n === 0 && !corners.data && corners.loading && Array.from({ length: 6 }, (_, i) => <div key={i} className="corner skeleton" />)} {/* טעינה ראשונה */}
                  </div>
                </section>
              ))}
            </nav>
            {corners.error && !corners.data && <p className="note">אין חיבור כרגע. נסו שוב בעוד רגע</p>} {/* תקלה ואין גיבוי */}

            <VideoOfDay />                                        {/* סרטון היום */}

            <PushButton />                                        {/* התראות לטלפון */}

            <h2 className="section-title">רוצים לפרסם?</h2>
            <Link to="/publish" className="btn wide">פרסום בקהילה</Link>  {/* כל הטפסים */}
          </>
        )}
      </main>
    </>
  );
}
