// "ספרייה": כל התוכן, בכל השלבים. נחמי משנה שם, מעבירה פינה, קובעת תאריך סיום, מפרסמת או מורידה.
// עורך רואה כאן רק את מה שהוא שלח, ואת ההערה של נחמי אם הוחזר לתיקון – ויכול לתקן את השם/פינה ולשלוח שוב לאישור.
import { lazy, Suspense, useEffect, useState } from 'react';              // כלים של React
import { useSearchParams } from 'react-router-dom';
import { STUDIO_URL } from '../../components/Menu';
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { useAuth } from '../../lib/auth';
import { useCached } from '../../lib/cache';
import { getCorners } from '../../lib/api';
import { IN_LIBRARY, lastNotes, listItems, scheduleItems } from '../../lib/admin';
import { byMonth, dayOf, isPinned, matches, monthName } from '../../lib/months';          // חיפוש לפי חודש
import { planByTitle, when } from '../../lib/schedule';                   // תזמון לפי התאריך שבשם
import { addDay, ilToday } from '../../lib/weather';                      // היום בישראל
import { kindOf, kindsIn } from '../../lib/kinds';                       // קטגוריות: בוקר טוב, לילה טוב…
import { prepareDrive } from '../../lib/drive';                          // Google מוכן מראש (שהחלון לא ייחסם)
import { LoadFailed } from '../../components/LoadFailed';               // "לא הצלחנו לטעון"
import { thumbUrl } from '../../lib/media';
import { drop, fresh, keep, recall } from '../../lib/memory';            // מה שכבר נטען – מיד
import { useDebounced } from '../../lib/useDebounced';
import type { Item, ItemStatus } from '../../lib/types';

const Edit = lazy(() => import('../../components/EditItem'));             // חלון העריכה (עורך)
const Options = lazy(() => import('../../components/ItemActions'));       // "אפשרויות" (הנהלה)

const TABS: [string, ItemStatus[]][] = [                                    // לשוניות סינון
  ['הכול', IN_LIBRARY], ['בקהילה', ['published']], ['מחכה', ['pending_review']], ['לתיקון', ['changes_requested']],
  ['עוד לא בקהילה', ['draft']], ['הוסר', ['archived']],
];
const STATUS_LABEL: Record<ItemStatus, string> = {                  // שם השלב בעברית
  published: 'בקהילה', pending_review: 'מחכה לאישור', changes_requested: 'הוחזר לתיקון', draft: 'בספרייה', archived: 'הוסר מהקהילה',
};

const inTab = (i: Item, tab: number) => TABS[tab][1].includes(i.status); // שייך ללשונית?
function quick(tab: number, term: string): Item[] | undefined {             // מה שאפשר להציג מיד, עד שהמסד עונה
  return recall<Item[]>(`lib:${tab}:${term}`)                              // בדיוק הסינון הזה כבר נטען
    ?? (TABS[tab][1].includes('archived') ? undefined : recall<Item[]>('lib:0:')?.filter((i) => inTab(i, tab) && (term.trim().length < 2 || matches(i.title, term)))); // או מתוך הרשימה המלאה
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
  const [sp] = useSearchParams();                                         // ‎?q=שידוכים – קישור ישר לחיפוש
  const [q, setQ] = useState(() => sp.get('q') ?? '');                                          // חיפוש
  const term = useDebounced(q, 300);
  const [items, setItems] = useState<Item[] | null>(() => quick(0, q) ?? null);
  const [notes, setNotes] = useState<Record<string, string>>({});          // הערות תיקון
  const [edit, setEdit] = useState<Item | null>(null);                     // פריט בעריכה
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);                             // הטעינה נכשלה?
  const cname = (id: string | null) => corners.data?.find((c) => c.id === id)?.title ?? 'בלי פינה';
  const [folder, setFolder] = useState<string | null>(() => sp.get('folder')); // באיזו תיקייה (פינה) אנחנו; ריק = ראש הספרייה. ‎?folder= – קישור מתוך הפינה
  const [kind, setKind] = useState<string | null>(null);                   // קטגוריה בתוך התיקייה (בוקר טוב…)
  const go = (f: string | null, k: string | null = null) => { setFolder(f); setKind(k); }; // מעבר בין תיקיות
  const NONE = 'none';                                                     // "תיקייה" לפריטים בלי פינה
  const all = corners.data ?? [];                                          // כל הפינות
  const kids = (pid: string | null) => all.filter((c) => (c.parent_id ?? null) === pid); // תתי-תיקיות של תיקייה
  const under = (id: string): string[] => [id, ...kids(id).flatMap((c) => under(c.id))]; // תיקייה + כל מה שבתוכה
  const countIn = (id: string) => {                                        // כמה פריטים בתיקייה (כולל תתי-תיקיות)
    const pool = (term.trim().length >= 2 ? recall<Item[]>('lib:0:') : null) ?? items; // בחיפוש: סופרים מהרשימה המלאה, לא מתוצאות החיפוש
    if (id === NONE) return pool?.filter((i) => !i.corner_id || !all.some((c) => c.id === i.corner_id)).length ?? 0;
    const ids = under(id); return pool?.filter((i) => i.corner_id && ids.includes(i.corner_id)).length ?? 0;
  };
  const path = (id: string | null) => {                                    // שביל: ספרייה ‹ מתכונים ‹ פרווה
    const out: { id: string; title: string }[] = [];
    let c = all.find((x) => x.id === id);
    while (c) { out.unshift({ id: c.id, title: c.title }); c = all.find((x) => x.id === c!.parent_id); } // עולים עד הראש
    return out;
  };
  const advRoot = all.find((c) => c.title === 'מפרסמים');                  // תיקיית המפרסמים (בתוך "פרסומים והמלצות")
  const advertisers = advRoot ? kids(advRoot.id).sort((a, b) => a.title.localeCompare(b.title, 'he')) : []; // כל המפרסמים, לפי א"ב – קיצור דרך בראש הספרייה
  const t2 = term.trim();                                                  // מה שמחפשים
  const folderHits = t2.length >= 2 ? all.filter((c) => c.title !== 'חומרי מקור' && matches(c.title, t2)).slice(0, 12) : []; // תיקיות שהשם שלהן מתאים לחיפוש ("פוד אפיל" ← התיקייה של פוד אפיל)
  const trail = (id: string) => path(id).map((c) => c.title).join(' ‹ ');  // איפה התיקייה נמצאת
  const plan = admin ? planByTitle(recall<Item[]>('lib:0:') ?? items ?? []) : []; // סרטונים עם תאריך בשם שעוד לא תוזמנו
  const [planning, setPlanning] = useState<'ask' | 'busy' | null>(null);   // חלונית התזמון
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null); // מה יצא
  async function planAll() {                                               // "לתזמן את כולם"
    setPlanning('busy'); setSaid(null);
    try {
      const n = await scheduleItems(plan.map(({ id, at }) => ({ id, at: at.replace('T', ' ') })));
      setSaid({ ok: true, text: `${n} סרטונים תוזמנו ✓` }); drop('lib:'); drop('today'); setTick((t) => t + 1);
    } catch (e) { setSaid({ ok: false, text: (e as Error).message }); }
    setPlanning(null);
  }
  function patched(id: string, patch: Partial<Item>) {                     // השתנה → הרשימה משתנה מיד, ומתרעננת ברקע
    const full = recall<Item[]>('lib:0:')?.map((i) => (i.id === id ? { ...i, ...patch } : i));
    drop('lib:'); drop('review'); drop('today'); if (full) keep('lib:0:', full); // שאר הרשימות ייבנו ממנה
    setTick((t) => t + 1);
  }
  const flat = TABS[tab][0] === 'בקהילה';                                  // "בקהילה": רשימה אחת, בלי תיקיות – רואים מיד מה באוויר
  const searching = term.trim().length >= 2 || flat;                       // בחיפוש – רשימה אחת מכל התיקיות
  const inside = searching ? items : items?.filter((i) =>                    // הפריטים שמוצגים כאן
    folder === NONE ? !i.corner_id || !all.some((c) => c.id === i.corner_id) : folder !== null && i.corner_id === folder);
  const groups = !searching && folder !== null && inside && inside.length > 8 ? kindsIn(inside) : []; // תיקייה גדולה ומעורבת → מחולקת לקטגוריות
  const split = groups.length > 1;                                         // יש מה לחלק?
  const here = !split ? inside : kind ? inside!.filter((i) => kindOf(i, inside!) === kind) : []; // בתוך קטגוריה – רק שלה
  const subs = searching ? [] : folder === null                            // התיקיות שמוצגות כאן
    ? [...kids(null), ...(countIn(NONE) ? [{ id: NONE, title: 'בלי פינה', icon: '' }] : [])]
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

  const shidduch = searching && !flat ? /^שידו[כך]/.test(term.trim()) : !!folder && cname(folder) === 'שידוכים'; // מחפשים שידוכים, או בתוך הפינה
  const today = ilToday(), tomorrow = addDay(today, 1);                     // לסימון "היום" / "מחר" / "עבר התאריך"
  const isPast = (i: Item) => { const d = dayOf(i.title); return !!d && d < today; };
  const pins = (here?.filter(isPinned) ?? []).sort((a, b) => a.title.localeCompare(b.title, 'he')); // דפים קבועים – תמיד ראשונים
  const live = here?.filter((i) => !isPinned(i) && !isPast(i)) ?? [], past = (here?.filter((i) => !isPinned(i) && isPast(i)) ?? []).sort((a, b) => dayOf(b.title)!.localeCompare(dayOf(a.title)!)); // מה שעבר – מהאחרון לישן
  const soonest = (a: Item, b: Item) => (dayOf(a.title) ?? '9').localeCompare(dayOf(b.title) ?? '9'); // בתיקייה: הקרוב ביותר ראשון
  const dayTag = (i: Item) => { const d = dayOf(i.title); return !d ? null : d === today ? <b className="day now">היום · </b> : d === tomorrow ? <b className="day">מחר · </b> : d < today ? <b className="day old">עבר התאריך · </b> : null; };
  const row = (it: Item) => {                                              // שורה אחת ברשימה
      const expired = it.expires_at && new Date(it.expires_at) < new Date();
      return (
        <div key={it.id}><button className="row" onClick={() => canOpen(it) && setEdit(it)} disabled={!canOpen(it)}>
          <span className="r-thumb" style={{ backgroundImage: thumbUrl(it) ? `url("${thumbUrl(it)}")` : undefined }} />
          <span className="r-text"><b>{it.title}</b>
            <small>{dayTag(it)}{cname(it.corner_id)} · <i className={'st ' + it.status}>{STATUS_LABEL[it.status]}</i>
              {it.publish_at && <> · יעלה {when(it.publish_at)}</>}
              {it.expires_at && <> · {expired ? 'הסתיים' : 'עד'} {new Date(it.expires_at).toLocaleDateString('he-IL')}</>}</small>
            {notes[it.id] && <small className="fixnote">הערת נחמי: {notes[it.id]}</small>}</span>
          {admin && <span className="r-more" aria-hidden>⋯</span>}            {/* רומז: יש אפשרויות */}
        </button>
        </div>
      );
  };

  return (
    <>
      <TopBar title={admin ? 'ספרייה' : 'מה שלחתי'} />
      <main className="page">
        <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש: שם מפרסם, שם סרטון, חודש…" aria-label="חיפוש בספרייה לפי שם" /> {/* שם לשדה גם לקורא מסך */}
        <div className="tabs">{TABS.map(([l], i) => <button key={l} className={'tab' + (i === tab ? ' on' : '')} aria-pressed={i === tab} onClick={() => setTab(i)}>{l}</button>)}</div> {/* הלשונית הנבחרת מוכרזת */}
        {said && <p className={said.ok ? 'pill ok' : 'err'} role={said.ok ? 'status' : 'alert'}>{said.text}</p>}
        {plan.length > 0 && !searching && folder === null && (                                 /* יש סרטונים עם תאריך בשם → להעלות אותם לבד */
          <section className="missing" aria-label="תזמון לפי תאריך">
            <p><b>{plan.length} סרטונים עם תאריך בשם</b><br />אפשר שכל אחד יעלה לבד ביום שלו, בלי התראה לטלפונים.</p>
            {!planning ? <button className="btn wide" onClick={() => setPlanning('ask')}>לתזמן את כולם</button> : <>
              <ul className="plain">{plan.slice(0, 4).map((p) => <li key={p.id}>{p.title.slice(0, 34)}… · {p.at.slice(11)}</li>)}</ul>
              <p className="small">ועד {plan[plan.length - 1].at.slice(8, 10)}.{plan[plan.length - 1].at.slice(5, 7)}. בוקר ב-7:00, יצירה ב-16:00, לילה ב-20:30. כל אחד אפשר לשנות או לבטל בלחיצה עליו.</p>
              <div className="two"><button className="btn" disabled={planning === 'busy'} onClick={planAll}>{planning === 'busy' ? 'רגע…' : 'כן, לתזמן'}</button>
                <button className="btn ghost" disabled={planning === 'busy'} onClick={() => setPlanning(null)}>לא עכשיו</button></div></>}
          </section>)}
        {!searching && folder !== null && (                                 /* שביל התיקיות – לחיצה חוזרת אחורה */
          <nav className="crumbs" aria-label="איפה אני בספרייה">
            <button className="link" onClick={() => go(null)}>ספרייה</button>
            {(folder === NONE ? [{ id: NONE, title: 'בלי פינה' }] : path(folder)).map((c) => (
              <span key={c.id}> ‹ {c.id === folder && !(split && kind) ? <b aria-current="page">{c.title}</b> : <button className="link" onClick={() => go(c.id)}>{c.title}</button>}</span>))}
            {split && kind && <span> ‹ <b aria-current="page">{kind}</b></span>}
          </nav>)}
        {failed ? <LoadFailed onRetry={() => setTick((t) => t + 1)} /> : !items ? <p className="note">טוען…</p> : (<>
          {searching && !flat && folderHits.length > 0 && (                  /* חיפוש: קודם התיקיות שמתאימות – לחיצה נכנסת לכל החומר שבהן */
            <section aria-label="תיקיות שמתאימות לחיפוש">
              <h3 className="month">תיקיות</h3>
              <div className="rows">{folderHits.map((c) => (
                <button key={c.id} className="row fhit" onClick={() => { setQ(''); go(c.id); }}>
                  <span className="r-text"><b>📁 {c.title}</b><small>{trail(c.id)} · {countIn(c.id)} פריטים</small></span>
                </button>))}</div>
              <h3 className="month">קבצים</h3>
            </section>)}
          {!searching && folder === null && advertisers.length > 0 && (     /* ראש הספרייה: המפרסמים בלחיצה אחת */
            <section aria-label="מפרסמים">
              <h3 className="month">מפרסמים – לחיצה על שם רואה את כל החומר שלו</h3>
              <div className="corners folders">
                {advertisers.map((c) => { const n = countIn(c.id); return (
                  <button key={c.id} className={'corner' + (n ? '' : ' empty')} onClick={() => go(c.id)} aria-label={`${c.title}, ${n} פריטים`}>
                    {c.title}<small className="cnt">{n}</small>
                  </button>); })}
              </div>
              <h3 className="month">כל התיקיות</h3>
            </section>)}
          {subs.length > 0 && (                                              /* תיקיות (פינות) – כמו במחשב */
            <div className="corners folders">
              {subs.map((c) => { const n = countIn(c.id); return (
                <button key={c.id} className={'corner' + (n ? '' : ' empty')} onClick={() => go(c.id)} aria-label={`${c.title}, ${n} פריטים`}>
                  {c.title}<small className="cnt">{n}</small>
                </button>); })}
            </div>)}
          {split && !kind && (                                              /* קטגוריות בתוך התיקייה */
            <div className="corners folders">
              {groups.map((g) => <button key={g.name} className="corner" onClick={() => setKind(g.name)} aria-label={`${g.name}, ${g.n} פריטים`}>
                {g.name}<small className="cnt">{g.n}</small></button>)}
            </div>)}
          {shidduch && <a className="btn wide" href={`${STUDIO_URL}#shidduchim`}>להכין דף שידוך עם פרטים</a>} {/* התבנית בסטודיו */}
          {!here?.length ? ((folder !== null && !(split && !kind)) || searching ? <p className="note">אין כאן פריטים</p> : null) : <>
            {pins.length > 0 && <div className="rows">{pins.map(row)}</div>}
            {(flat ? [{ month: '', items: [...live].sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? '')) }] : searching ? byMonth(live) : [{ month: '', items: byMonth(live).flatMap((g) => g.items).sort(soonest) }]).map((g) => <div key={g.month} className="rows"> {/* בחיפוש: החודש הנוכחי ראשון */}
              {g.month && <h3 className="month">{monthName(g.month)}</h3>}
              {g.items.map(row)}
            </div>)}
            {past.length > 0 && <details className="help-sec" open={!live.length && !pins.length} style={{ marginTop: 14 }}> {/* מה שעבר יומו – לא מפריע, אבל לא נמחק */}
              <summary>עבר התאריך ({past.length})</summary>
              <div className="rows" style={{ marginTop: 10 }}>{past.map(row)}</div>
            </details>}
          </>}
        </>)}
      </main>
      {edit && admin && <Suspense fallback={null}><Options item={edit} note={notes[edit.id]} onClose={() => setEdit(null)} onChange={(p) => patched(edit.id, p)} /></Suspense>}
      {edit && !admin && <Suspense fallback={null}><Edit item={edit} admin={admin} note={notes[edit.id]} onClose={() => setEdit(null)} onSaved={(patch) => { patched(edit.id, patch); setEdit(null); }} /></Suspense>}
    </>
  );
}
