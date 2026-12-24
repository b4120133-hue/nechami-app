// "מחכה לאישור": כל מה שהעורכים שלחו. נחמי צופה, ולוחצת "מאשרת" או "להחזיר לתיקון" עם הערה.
import { useEffect, useRef, useState } from 'react';                       // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק נחמי
import { listItems, review } from '../../lib/admin';                       // פעולות
import { thumbUrl } from '../../lib/media';                                 // תמונה ממוזערת
import { MediaView } from '../../components/MediaView';                    // הקובץ עצמו
import { drop, fresh, keep, recall } from '../../lib/memory';              // מה שכבר נטען – מיד
import { useCached } from '../../lib/cache';
import { Link } from 'react-router-dom';                                   // מעבר למיון                               // שמות הפינות
import { getCorners } from '../../lib/api';
import { sortCount, toTrash } from '../../lib/sort';                                 // לזבל (אפשר להחזיר)
import type { Item } from '../../lib/types';
import { ShareStatus } from '../../components/ShareStatus';            // שיתוף לסטטוס
import { LoadFailed } from '../../components/LoadFailed';               // "לא הצלחנו לטעון"
import { prepareDrive } from '../../lib/drive';                          // Google מוכן מראש (שהחלון לא ייחסם)
import { useModal } from '../../lib/useModal';                          // חלון נגיש: פוקוס, Esc, הקפאת הרקע

const DEST = [['community', 'הקהילה'], ['status', 'סטטוס'], ['facebook', 'פייסבוק'], ['instagram', 'אינסטגרם']] as const; // לאן אפשר לפרסם

export default function Review() {
  return <StaffOnly admin><ReviewInner /></StaffOnly>;
}

function ReviewInner() {
  const [items, setItems] = useState<Item[] | null>(() => recall<Item[]>('review') ?? null); // מה מחכה
  const [toSort, setToSort] = useState(0);                                 // כמה סרטונים מחכים למיון
  useEffect(() => { sortCount().then(setToSort).catch(() => {}); }, []);  // סופרים פעם אחת בכניסה
  const [failed, setFailed] = useState(false);                             // הטעינה נכשלה?
  const [open, setOpen] = useState<Item | null>(null);                     // הפריט שנפתח לצפייה
  const [tick, setTick] = useState(0);                                     // "לרענן את הרשימה"
  const [pick, setPick] = useState<string[] | null>(null);                 // בחירת כמה יחד (ריק = לא במצב בחירה)
  const [busy, setBusy] = useState<string | null>(null);                   // "מאשר 2 מתוך 5"
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null); // מה יצא
  const can = (it: Item) => !!it.corner_id && (!!it.storage_path || !it.drive_file_id); // בלי פינה / קובץ ישן בדרייב – מאשרים אחד-אחד
  async function approveAll() {                                            // מאשר את כל מה שסומן, אחד אחרי השני
    const todo = (items ?? []).filter((i) => pick?.includes(i.id)), bad: string[] = [], done: string[] = [];
    setSaid(null);
    for (const [n, it] of todo.entries()) {
      setBusy(`מאשר ${n + 1} מתוך ${todo.length}…`);
      try { await review(it, 'approved', ''); done.push(it.id); } catch { bad.push(it.title); } // אחד נכשל → ממשיכים לשאר
    }
    const left = (items ?? []).filter((i) => !done.includes(i.id));
    keep('review', left); drop('lib:'); drop('counts'); setItems(left); setPick(null); setBusy(null); setTick((t) => t + 1);
    setSaid(bad.length ? { ok: false, text: `${done.length} אושרו. לא הצליח: ${bad.join(', ')}. אפשר לנסות שוב` } : { ok: true, text: `${done.length} עלו לקהילה ✓` });
  }
  const corners = useCached('corners', getCorners);                        // שמות הפינות
  const cname = (id: string | null) => corners.data?.find((c) => c.id === id)?.title ?? 'בלי פינה';

  useEffect(() => { prepareDrive(); }, []);                                // טוענים את Google מראש
  useEffect(() => {                                                        // טוען מהמסד
    let alive = true; setFailed(false);
    fresh('review', () => listItems({ status: ['pending_review'] })).then((l) => alive && setItems(l), () => alive && setFailed(true));
    return () => { alive = false; };
  }, [tick]);

  return (
    <>
      <TopBar title="מחכה לאישור" />
      <main className="page">
        {!!toSort && <Link className="btn wide" style={{ margin: '12px 0' }} to="/admin/sort">{toSort === 1 ? 'סרטון אחד מחכה למיון' : `${toSort} סרטונים מחכים למיון`} – למיין</Link>} {/* מה שהועלה למיון – גם כאן */}
        {said && <p className={said.ok ? 'pill ok' : 'err'} role={said.ok ? 'status' : 'alert'}>{said.text}</p>}
        {items && items.length > 1 && (!pick ? <button className="btn ghost wide" style={{ margin: '12px 0' }} onClick={() => setPick([])}>לאשר כמה יחד</button> : (
          <div className="two" style={{ margin: '12px 0' }}>
            <button className="btn" disabled={!pick.length || !!busy} onClick={approveAll}>{busy ?? (pick.length ? `לאשר ולפרסם ${pick.length}` : 'מסמנים מה לאשר')}</button>
            <button className="btn ghost" disabled={!!busy} onClick={() => setPick(pick.length ? null : items.filter(can).map((i) => i.id))}>{pick.length ? 'ביטול' : 'לסמן הכול'}</button>
          </div>))}
        {failed && !items ? <LoadFailed onRetry={() => setTick((t) => t + 1)} /> : !items ? <p className="note">טוען…</p> : !items.length ? <p className="note">אין כרגע מה לאשר</p> : (
          <div className="rows">
            {items.map((it) => (                                           // שורה לכל פריט
              <button key={it.id} className={'row' + (pick?.includes(it.id) ? ' picked' : '')} aria-pressed={pick ? pick.includes(it.id) : undefined} disabled={!!busy || (!!pick && !can(it))}
                onClick={() => (pick ? setPick(pick.includes(it.id) ? pick.filter((x) => x !== it.id) : [...pick, it.id]) : setOpen(it))}>
                <span className="r-thumb" style={{ backgroundImage: thumbUrl(it) ? `url("${thumbUrl(it)}")` : undefined }} />
                <span className="r-text"><b>{it.title}</b><small>{cname(it.corner_id)}</small></span>
                <span className="r-go" aria-hidden>{!pick ? 'לצפייה' : !can(it) ? 'רק לבד' : pick.includes(it.id) ? 'מסומן' : 'לסמן'}</span> {/* החץ לא מוקרא */}
              </button>
            ))}
          </div>
        )}
      </main>
      {open && <Decide item={open} onClose={() => setOpen(null)} onDone={() => {                                                     // הוחלט → יורד מהרשימה מיד
        const left = (items ?? []).filter((i) => i.id !== open.id);
        keep('review', left); drop('lib:'); drop('counts');
        setItems(left); setOpen(null); setTick((t) => t + 1);
      }} />}
    </>
  );
}

function Decide({ item, onClose, onDone }: { item: Item; onClose: () => void; onDone: () => void }) { // חלון החלטה
  const [note, setNote] = useState('');                                    // הערה לתיקון
  const [mode, setMode] = useState<'view' | 'fix'>('view');                // צפייה / כתיבת הערה
  const [to, setTo] = useState<string[]>(['community']);                   // לאן לפרסם
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);                                // החלון
  useModal(true, box, onClose);                                            // פוקוס נכנס, Esc סוגר, חוזרים לשורה שנלחצה

  async function act(d: 'approved' | 'changes') {                          // מאשרת / מחזירה
    if (d === 'changes' && !note.trim()) { setErr('כותבים מה לתקן'); return; }
    setBusy(true); setErr(null);
    try { await review(item, d, note, to); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  async function quiet(run: () => Promise<unknown>) {                       // שמירה אצלה / לזבל – בלי פרסום לקהל
    setBusy(true); setErr(null);                                           // נועל כפתורים
    try { await run(); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); } // הצליח → נסגר; נכשל → הודעה
  }

  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="decide-title" ref={box} tabIndex={-1}> {/* חלון החלטה נגיש */}
        <div className="sheet-head"><b id="decide-title">{item.title}</b><button className="icon-btn" onClick={onClose} aria-label="סגירה">סגירה</button></div>
        <MediaView item={item} small />                                   {/* הסרטון (מהאחסון שלנו, או מהדרייב לפריט ישן) */}
        {item.body && <div className="body-text">{item.body}</div>}
        <ShareStatus item={item} group />                                 {/* לשתף בוואטסאפ: לסטטוס או ישר לקבוצה */}
        {mode === 'view' ? (
          <>
            <p className="small">לפרסם ב:</p>
            {!to.includes('community') && <p className="note small">בלי "הקהילה" – הפריט נשמר בספרייה (לא גלוי לקהל). השאר רק נרשם בינתיים.</p>}
            <div className="chips">{DEST.map(([k, l]) => {                // סימון יעדים
              const on = to.includes(k);
              return <button key={k} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on}
                onClick={() => setTo(on ? to.filter((x) => x !== k) : [...to, k])}>{l}</button>;
            })}</div>
            {err && <p className="err" role="alert">{err}</p>}          {/* שגיאה מוכרזת */}
            <div className="two">
              <button className="btn" disabled={busy || !to.length} onClick={() => act('approved')}>לאשר</button>
              <button className="btn ghost" disabled={busy} onClick={() => setMode('fix')}>להחזיר לתיקון</button>
            </div>
            <div className="two">                                          {/* בלי לפרסם לקהל */}
              <button className="btn ghost" disabled={busy} onClick={() => quiet(() => review(item, 'approved', '', to.filter((x) => x !== 'community')))}>לשמור רק אצלי</button>
              <button className="btn ghost" disabled={busy} onClick={() => quiet(() => toTrash(item))}>לזבל</button>
            </div>
            <p className="note small">"לשמור רק אצלי" – לא עולה לקהל ולא נשלחת התראה. נמצא בספרייה, בלשונית "עוד לא בקהילה". "לזבל" – אפשר להחזיר מהספרייה, בלשונית "הוסר".</p>
          </>
        ) : (
          <>
            <label className="field">מה לתקן?<textarea value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!err || undefined} aria-describedby={err ? 'fix-err' : undefined} autoFocus placeholder="למשל: לקצר את הפתיחה, להחליף מוזיקה…" /></label>
            {err && <p className="err" role="alert" id="fix-err">{err}</p>} {/* שגיאה מוכרזת ומחוברת לשדה */}
            <div className="two">
              <button className="btn" disabled={busy} onClick={() => act('changes')}>לשלוח לתיקון</button>
              <button className="btn ghost" onClick={() => setMode('view')}>חזרה</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
