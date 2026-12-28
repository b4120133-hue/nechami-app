// "למיון" (נחמי): כל הסרטונים שמחכים, כרשת של תמונות קטנות (החדשים ראשונים). לוחצים על אחד → שם, פינה → לשמור / לפרסם / לזבל → חוזרים לרשת.
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { CornerPicker, buildTree } from '../../components/CornerPicker'; // בחירת פינה כמו בדף הבית (תיקיות)
import { Link } from 'react-router-dom';                                   // קישור בתוך האפליקציה
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { MediaView } from '../../components/MediaView';                    // הנגן
import { useCached } from '../../lib/cache';                               // שמירה בזיכרון (הפינות)
import { getCorners } from '../../lib/api';                                // הפינות
import { drop } from '../../lib/memory';                                   // לרענן את הספרייה
import { thumbUrl } from '../../lib/media';                                // התמונה הממוזערת של סרטון
import { listToSort, sortTo, toTrash } from '../../lib/sort';              // המיון
import type { Item } from '../../lib/types';                               // תיאור פריט

export default function Sort() { return <StaffOnly admin><Inner /></StaffOnly>; } // רק נחמי

const clean = (n: string) => n.replace(/\.[^.]{1,5}$/, '').replace(/[_-]+/g, ' ').trim(); // שם התחלתי מהקובץ

function Inner() {
  const corners = useCached('corners', getCorners);                        // הפינות
  const tree = useMemo(() => buildTree(corners.data ?? []), [corners.data]); // העץ – לשם הפינה בהודעה
  const [list, setList] = useState<Item[] | undefined>(undefined);         // כל מה שמחכה (undefined = עוד טוען)
  const [item, setItem] = useState<Item | null>(null);                     // הסרטון שנבחר (null = מציגים את הרשת)
  const [title, setTitle] = useState('');                                  // השם
  const [corner, setCorner] = useState('');                                // הפינה
  const [busy, setBusy] = useState(false);                                 // פעולה באמצע
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); // הודעה אחרי פעולה
  const [err, setErr] = useState<string | null>(null);                     // שגיאת טעינה

  async function load() {                                                  // טוען את כל הרשימה
    setErr(null);                                                          // מנקים שגיאה קודמת
    try { setList(await listToSort()); }                                   // הרשימה
    catch (e) { setErr((e as Error).message); setList([]); }               // לא נטען → הודעה
  }
  useEffect(() => { load(); }, []);                                        // פעם אחת בכניסה

  function open(it: Item) {                                                // לחיצה על תמונה קטנה → פותחים את הסרטון
    setItem(it); setTitle(clean(it.title)); setCorner(''); setMsg(null);  // שם התחלתי, פינה ריקה
    window.scrollTo(0, 0);                                                 // לראש המסך
  }

  async function act(job: () => Promise<unknown>, text: string) {          // פעולה → הודעה → חזרה לרשת
    setBusy(true); setMsg(null);                                           // מתחילים
    try {
      await job(); drop('lib:'); drop('today');                            // עשינו → מרעננים את הספרייה ואת הבית
      setList((l) => (l ?? []).filter((x) => x.id !== item?.id));          // מורידים מהרשת בלי לחכות לשרת
      setItem(null); setMsg({ ok: true, text });                           // חוזרים לרשת עם הודעה
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }     // נכשל → נשארים בסרטון עם הודעה
    setBusy(false);                                                        // סיימנו
  }
  const name = corner ? tree.byId.get(corner)?.title ?? '' : '';          // שם הפינה להודעה

  return (
    <>
      <TopBar title="למיון" />
      <main className="page">
        {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
        {err && <p className="err" role="alert">{err}</p>}
        {item ? <>                                                         {/* סרטון אחד פתוח */}
            <button className="btn ghost wide" style={{ marginBottom: 12 }} disabled={busy} onClick={() => { setItem(null); setMsg(null); }}>→ חזרה לכל הסרטונים</button>
            <MediaView item={item} />
            <label className="field">שם הסרטון<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
            <CornerPicker label="לאיזו פינה?" corners={corners.data} value={corner} onChange={setCorner} /> {/* אריחים ותיקיות כמו בדף הבית */}
            <div className="two">
              <button className="btn" disabled={busy || !corner} onClick={() => act(() => sortTo(item, corner, title, true), `עלה לקהילה ✓ בפינה ${name}`)}>לפרסם עכשיו</button>
              <button className="btn ghost" disabled={busy || !corner} onClick={() => act(() => sortTo(item, corner, title, false), `נשמר ✓ בספרייה, בפינה ${name}`)}>לשמור בפינה</button>
            </div>
            <button className="btn ghost wide" style={{ marginTop: 10 }} disabled={busy} onClick={() => act(() => toTrash(item), 'הועבר לזבל ✓ (אפשר להחזיר מהספרייה, בלשונית "הוסר")')}>לזבל</button>
          </>
          : list === undefined ? <p className="note">טוען…</p>               // עוד טוען
          : !list.length ? <p className="note">אין סרטונים שמחכים למיון</p>  // הכול מוין
          : <>                                                             {/* הרשת: כל מה שמחכה, החדשים ראשונים */}
            <p className="note small">{list.length === 1 ? 'סרטון אחד מחכה למיון' : `${list.length} סרטונים מחכים למיון`} – לוחצים על סרטון כדי למיין אותו</p>
            <ul className="sort-grid">
              {list.map((it) => {                                          // תמונה קטנה לכל סרטון
                const t = thumbUrl(it);                                    // התמונה (אם יש)
                return (
                  <li key={it.id}>
                    <button onClick={() => open(it)} aria-label={clean(it.title)}>
                      {t ? <img src={t} alt="" loading="lazy" decoding="async" /> : <span className="sort-noimg">🎬</span>} {/* בלי תמונה → סמל */}
                      <span className="sort-name">{clean(it.title)}</span> {/* השם מתחת */}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>}
        <p className="note small" style={{ marginTop: 18 }}><Link to="/admin/sort-upload">להעלות עוד סרטונים למיון</Link></p>
      </main>
    </>
  );
}
