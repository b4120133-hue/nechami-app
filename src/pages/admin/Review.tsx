// "מחכה לאישור": כל מה שהעורכים שלחו. נחמי צופה, ולוחצת "מאשרת" או "להחזיר לתיקון" עם הערה.
import { useEffect, useRef, useState } from 'react';                       // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק נחמי
import { listItems, review } from '../../lib/admin';                       // פעולות
import { thumbUrl } from '../../lib/media';                                 // תמונה ממוזערת
import { MediaView } from '../../components/MediaView';                    // הקובץ עצמו
import { drop, fresh, keep, recall } from '../../lib/memory';              // מה שכבר נטען – מיד
import { useCached } from '../../lib/cache';                               // שמות הפינות
import { getCorners } from '../../lib/api';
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
  const [failed, setFailed] = useState(false);                             // הטעינה נכשלה?
  const [open, setOpen] = useState<Item | null>(null);                     // הפריט שנפתח לצפייה
  const [tick, setTick] = useState(0);                                     // "לרענן את הרשימה"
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
        {failed && !items ? <LoadFailed onRetry={() => setTick((t) => t + 1)} /> : !items ? <p className="note">טוען…</p> : !items.length ? <p className="note">אין כרגע מה לאשר 🎉</p> : (
          <div className="rows">
            {items.map((it) => (                                           // שורה לכל פריט
              <button key={it.id} className="row" onClick={() => setOpen(it)}>
                <span className="r-thumb" style={{ backgroundImage: thumbUrl(it) ? `url("${thumbUrl(it)}")` : undefined }} />
                <span className="r-text"><b>{it.title}</b><small>{cname(it.corner_id)}</small></span>
                <span className="r-go" aria-hidden>לצפייה ←</span> {/* החץ לא מוקרא */}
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
    if (d === 'changes' && !note.trim()) { setErr('כתבי מה לתקן'); return; }
    setBusy(true); setErr(null);
    try { await review(item, d, note, to); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="decide-title" ref={box} tabIndex={-1}> {/* חלון החלטה נגיש */}
        <div className="sheet-head"><b id="decide-title">{item.title}</b><button className="icon-btn" onClick={onClose} aria-label="סגירה">✕</button></div>
        <MediaView item={item} small />                                   {/* הסרטון (מהאחסון שלנו, או מהדרייב לפריט ישן) */}
        {item.body && <div className="body-text">{item.body}</div>}
        <ShareStatus item={item} />                                       {/* לשתף לסטטוס בוואטסאפ */}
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
              <button className="btn" disabled={busy || !to.length} onClick={() => act('approved')}>✓ מאשרת</button>
              <button className="btn ghost" disabled={busy} onClick={() => setMode('fix')}>להחזיר לתיקון</button>
            </div>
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
