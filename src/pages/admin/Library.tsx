// "ספרייה": כל התוכן, בכל השלבים. נחמי משנה שם, מעבירה פינה, קובעת תאריך סיום, מפרסמת או מורידה.
// עורך רואה כאן רק את מה שהוא שלח, ואת ההערה של נחמי אם הוחזר לתיקון – ויכול לתקן את השם/פינה ולשלוח שוב לאישור.
import { useEffect, useMemo, useRef, useState } from 'react';              // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { useAuth } from '../../lib/auth';
import { useCached } from '../../lib/cache';
import { getCorners } from '../../lib/api';
import { lastNotes, listItems, publishItem, resubmit, titleTaken, unpublishItem, updateItem } from '../../lib/admin';
import { prepareDrive } from '../../lib/drive';                          // Google מוכן מראש (שהחלון לא ייחסם)
import { LoadFailed } from '../../components/LoadFailed';               // "לא הצלחנו לטעון"
import { thumbUrl } from '../../lib/media';
import { drop, fresh, keep, recall } from '../../lib/memory';            // מה שכבר נטען – מיד
import { useDebounced } from '../../lib/useDebounced';
import type { Item, ItemStatus } from '../../lib/types';
import { ShareStatus } from '../../components/ShareStatus';            // שיתוף לסטטוס
import { useModal } from '../../lib/useModal';                          // חלון נגיש: פוקוס, Esc, הקפאת הרקע

const TABS: [string, ItemStatus[]][] = [                                    // לשוניות סינון
  ['הכול', []], ['בקהילה', ['published']], ['מחכה', ['pending_review']], ['לתיקון', ['changes_requested']],
  ['בספרייה בלבד', ['draft']], ['הורד', ['archived']],
];
const STATUS_LABEL: Record<ItemStatus, string> = {                  // שם השלב בעברית
  published: 'בקהילה', pending_review: 'מחכה לאישור', changes_requested: 'הוחזר לתיקון', draft: 'בספרייה', archived: 'הורד מהקהילה',
};

const inTab = (i: Item, tab: number) => !TABS[tab][1].length || TABS[tab][1].includes(i.status); // שייך ללשונית?
function quick(tab: number, term: string): Item[] | undefined {             // מה שאפשר להציג מיד, עד שהמסד עונה
  return recall<Item[]>(`lib:${tab}:${term}`)                              // בדיוק הסינון הזה כבר נטען
    ?? recall<Item[]>('lib:0:')?.filter((i) => inTab(i, tab) && (term.trim().length < 2 || i.title.toLowerCase().includes(term.trim().toLowerCase()))); // או מתוך הרשימה המלאה
}

export default function Library() {
  return <StaffOnly><LibraryInner /></StaffOnly>;
}

function LibraryInner() {
  const { role, session } = useAuth();
  const admin = role === 'admin';
  const uid = session?.user.id;                                            // מי אני
  const corners = useCached('corners', getCorners);
  const [tab, setTab] = useState(0);                                       // איזו לשונית
  const [q, setQ] = useState('');                                          // חיפוש
  const term = useDebounced(q, 300);
  const [items, setItems] = useState<Item[] | null>(() => quick(0, '') ?? null);
  const [notes, setNotes] = useState<Record<string, string>>({});          // הערות תיקון
  const [edit, setEdit] = useState<Item | null>(null);                     // פריט בעריכה
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);                             // הטעינה נכשלה?
  const cname = (id: string | null) => corners.data?.find((c) => c.id === id)?.title ?? 'בלי פינה';
  const [folder, setFolder] = useState<string | null>(null);               // באיזו תיקייה (פינה) אנחנו; ריק = ראש הספרייה
  const NONE = 'none';                                                     // "תיקייה" לפריטים בלי פינה
  const all = corners.data ?? [];                                          // כל הפינות
  const kids = (pid: string | null) => all.filter((c) => (c.parent_id ?? null) === pid); // תתי-תיקיות של תיקייה
  const under = (id: string): string[] => [id, ...kids(id).flatMap((c) => under(c.id))]; // תיקייה + כל מה שבתוכה
  const countIn = (id: string) => {                                        // כמה פריטים בתיקייה (כולל תתי-תיקיות)
    if (id === NONE) return items?.filter((i) => !i.corner_id || !all.some((c) => c.id === i.corner_id)).length ?? 0;
    const ids = under(id); return items?.filter((i) => i.corner_id && ids.includes(i.corner_id)).length ?? 0;
  };
  const path = (id: string | null) => {                                    // שביל: ספרייה ‹ מתכונים ‹ פרווה
    const out: { id: string; title: string }[] = [];
    let c = all.find((x) => x.id === id);
    while (c) { out.unshift({ id: c.id, title: c.title }); c = all.find((x) => x.id === c!.parent_id); } // עולים עד הראש
    return out;
  };
  const searching = term.trim().length >= 2;                               // בחיפוש – רשימה אחת מכל התיקיות
  const here = searching ? items : items?.filter((i) =>                    // הפריטים שמוצגים כאן
    folder === NONE ? !i.corner_id || !all.some((c) => c.id === i.corner_id) : folder !== null && i.corner_id === folder);
  const subs = searching ? [] : folder === null                            // התיקיות שמוצגות כאן
    ? [...kids(null), ...(countIn(NONE) ? [{ id: NONE, title: 'בלי פינה', icon: '📂' }] : [])]
    : folder === NONE ? [] : kids(folder);

  useEffect(() => { if (admin) prepareDrive(); }, [admin]);               // נחמי: טוענים את Google מראש
  useEffect(() => {                                                        // טעינה לפי סינון/חיפוש
    let alive = true; setFailed(false);
    const now = quick(tab, term); if (now) setItems(now);                  // מיד מהזיכרון
    fresh(`lib:${tab}:${term}`, () => listItems({ status: TABS[tab][1], q: term, mine: admin ? undefined : uid })) // וטרי מהמסד
      .then(async (list) => {
        if (!alive) return; setItems(list);
        const n = await lastNotes(list.filter((i) => i.status === 'changes_requested').map((i) => i.id)).catch(() => ({})); // הערות (לא קריטי)
        if (alive) setNotes(n);
      }, () => { if (alive) { setItems(null); setFailed(true); } });       // נכשל → הודעה, לא "אין פריטים"
    return () => { alive = false; };
  }, [tab, term, admin, uid, tick]);
  const canOpen = (it: Item) => admin || it.status === 'draft' || it.status === 'changes_requested'; // עורך – רק מה שעוד לא אושר

  return (
    <>
      <TopBar title={admin ? 'ספרייה' : 'מה שלחתי'} />
      <main className="page">
        <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 חיפוש לפי שם" aria-label="חיפוש בספרייה לפי שם" /> {/* שם לשדה גם לקורא מסך */}
        <div className="tabs">{TABS.map(([l], i) => <button key={l} className={'tab' + (i === tab ? ' on' : '')} aria-pressed={i === tab} onClick={() => setTab(i)}>{l}</button>)}</div> {/* הלשונית הנבחרת מוכרזת */}
        {!searching && folder !== null && (                                 /* שביל התיקיות – לחיצה חוזרת אחורה */
          <nav className="crumbs" aria-label="איפה אני בספרייה">
            <button className="link" onClick={() => setFolder(null)}>📚 ספרייה</button>
            {(folder === NONE ? [{ id: NONE, title: 'בלי פינה' }] : path(folder)).map((c) => (
              <span key={c.id}> ‹ {c.id === folder ? <b aria-current="page">{c.title}</b> : <button className="link" onClick={() => setFolder(c.id)}>{c.title}</button>}</span>))}
          </nav>)}
        {failed ? <LoadFailed onRetry={() => setTick((t) => t + 1)} /> : !items ? <p className="note">טוען…</p> : (<>
          {subs.length > 0 && (                                              /* תיקיות (פינות) – כמו במחשב */
            <div className="corners folders">
              {subs.map((c) => { const n = countIn(c.id); return (
                <button key={c.id} className={'corner' + (n ? '' : ' empty')} onClick={() => setFolder(c.id)} aria-label={`${c.title}, ${n} פריטים`}>
                  <span className="ico" aria-hidden>{c.icon ?? '📁'}</span>{c.title}<small className="cnt">{n}</small>
                </button>); })}
            </div>)}
          {!here?.length ? (folder !== null || searching ? <p className="note">אין כאן פריטים</p> : null) : (
          <div className="rows">
            {here.map((it) => {
              const expired = it.expires_at && new Date(it.expires_at) < new Date();
              return (
                <button key={it.id} className="row" onClick={() => canOpen(it) && setEdit(it)} disabled={!canOpen(it)}>
                  <span className="r-thumb" style={{ backgroundImage: thumbUrl(it) ? `url("${thumbUrl(it)}")` : undefined }} />
                  <span className="r-text"><b>{it.title}</b>
                    <small>{cname(it.corner_id)} · <i className={'st ' + it.status}>{STATUS_LABEL[it.status]}</i>
                      {it.expires_at && <> · {expired ? 'הסתיים' : 'עד'} {new Date(it.expires_at).toLocaleDateString('he-IL')}</>}</small>
                    {notes[it.id] && <small className="fixnote">הערת נחמי: {notes[it.id]}</small>}</span>
                </button>
              );
            })}
          </div>
          )}
        </>)}
      </main>
      {edit && <Edit item={edit} admin={admin} note={notes[edit.id]} onClose={() => setEdit(null)} onSaved={(patch) => {                                                  // נשמר → הרשימה משתנה מיד, ומתרעננת ברקע
        const all = recall<Item[]>('lib:0:')?.map((i) => (i.id === edit.id ? { ...i, ...patch } : i));
        drop('lib:'); drop('review'); if (all) keep('lib:0:', all);        // שאר הרשימות ייבנו ממנה
        setEdit(null); setTick((t) => t + 1);
      }} />}
    </>
  );
}

function Edit({ item, admin, note, onClose, onSaved }: { item: Item; admin: boolean; note?: string; onClose: () => void; onSaved: (patch: Partial<Item>) => void }) { // חלון עריכה (נחמי – הכול; עורך – שם/פינה ושליחה שוב)
  const corners = useCached('corners', getCorners);
  const options = useMemo(() => {
    const all = corners.data ?? [];
    return all.filter((c) => !c.parent_id).flatMap((p) => [p, ...all.filter((c) => c.parent_id === p.id)]);
  }, [corners.data]);
  const [title, setTitle] = useState(item.title);
  const [corner, setCorner] = useState(item.corner_id ?? '');
  const [until, setUntil] = useState(item.expires_at ? item.expires_at.slice(0, 10) : '');
  const [dl, setDl] = useState(!!item.allow_download);                     // מותר לקהל לשמור לטלפון?
  const [err, setErr] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);                                 // עובד (העברה בדרייב לוקחת שנייה-שתיים)
  const box = useRef<HTMLDivElement>(null);                                // החלון
  useModal(true, box, onClose);                                            // פוקוס נכנס, Esc סוגר, חוזרים לשורה שנלחצה
  async function save(status?: ItemStatus) {                               // שמירה (ואולי שינוי שלב)
    if (!title.trim()) { setErr('צריך שם'); return; }
    const patch = { title: title.trim(), corner_id: corner || null,
      ...(admin ? { expires_at: until ? new Date(until + 'T23:59:00').toISOString() : null, allow_download: dl } : {}) }; // תאריך סיום והיתר הורדה – רק נחמי
    setBusy(true); setErr(null);
    try {
      let warn: string | null = null;                                      // אזהרה (נשמר, אבל משהו בדרייב לא הסתדר)
      if (status === 'published') await publishItem(item, patch);          // פרסום: הקובץ עובר לתיקיית הקהילה בדרייב
      else if (status === 'archived') warn = await unpublishItem(item, patch, 'archived'); // הורדה: לתיקיית "הורד מהקהילה"
      else if (status === 'draft' && item.status === 'published') warn = await unpublishItem(item, patch, 'draft'); // מהקהילה חזרה לספרייה: גם הקובץ יוצא מהתיקייה הגלויה
      else if (status === 'pending_review') {                              // עורך: "תיקנתי – שליחה שוב"
        if (await titleTaken(patch.title, patch.corner_id, item.id)) throw new Error('כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם');
        await resubmit(item, patch);
      }
      else if (!status && item.status === 'published' && patch.corner_id !== item.corner_id) await publishItem(item, patch); // פינה אחרת → גם הקובץ עובר לתיקייה שלה
      else await updateItem(item.id, { ...patch, ...(status ? { status } : {}) }); // סתם שמירה
      if (warn) { setErr(warn); setBusy(false); return; }                  // לא סוגרים – שיראו ויוכלו לנסות שוב
      onSaved({ ...patch, ...(status ? { status } : {}) });
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="edit-title" ref={box} tabIndex={-1}> {/* חלון עריכה נגיש */}
        <div className="sheet-head"><b id="edit-title">עריכה: {item.title}</b><button className="icon-btn" onClick={onClose} aria-label="סגירה">✕</button></div>
        <label className="field">שם<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field">פינה<select value={corner} onChange={(e) => setCorner(e.target.value)}>
          <option value="">בלי פינה</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.title}</option>)}</select></label>
        {note && <p className="note small fixnote">הערת נחמי: {note}</p>}  {/* מה ביקשה לתקן */}
        {admin && (item.kind === 'video' || item.kind === 'image') && <label className="check" style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0' }}>
          <input type="checkbox" checked={dl} onChange={(e) => setDl(e.target.checked)} /> מותר לקהל לשמור לטלפון / למחשב</label>} {/* ברירת מחדל: לא – צופים רק באפליקציה */}
        {admin && <label className="field">עד מתי להציג (לפרסום בתשלום)<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>}
        {err && <p className="err" role="alert">{err}</p>}              {/* שגיאה מוכרזת */}
        <button className="btn wide" disabled={busy} onClick={() => save()}>{busy ? "רגע…" : "שמירה"}</button>
        {!admin && <button className="btn wide" style={{ marginTop: 10 }} disabled={busy} onClick={() => save('pending_review')}>✓ תיקנתי – לשלוח שוב לאישור</button>}
        {!admin && <p className="note small">כדי להחליף את הסרטון עצמו – מעלים קובץ חדש ב"להעלות" (בשם קצת אחר), ואת זה אפשר להשאיר.</p>}
        {admin && <ShareStatus item={item} />}                            {/* לשתף לסטטוס בוואטסאפ */}
        {admin && <div className="two" style={{ marginTop: 10 }}>
          {item.status !== 'published'
            ? <button className="btn ghost" disabled={busy} onClick={() => save('published')}>לפרסם בקהילה</button>
            : <button className="btn ghost" disabled={busy} onClick={() => save('archived')}>להוריד מהקהילה</button>}
          {item.status !== 'draft' && <button className="btn ghost" disabled={busy} onClick={() => save('draft')}>להחזיר לספרייה</button>}
        </div>}
      </div>
    </div>
  );
}
