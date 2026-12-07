// "צוות": מי נכנס לניהול, מה מותר לו, ושליחת קישור כניסה בוואטסאפ – בלי מייל ובלי סיסמה.
// נחמי מוסיפה / משנה / מסירה. עורך רואה את הרשימה ויכול לשלוח קישור ראשון למי שעוד לא נכנס (או לעצמו, לטלפון נוסף).
import { useEffect, useRef, useState, type FormEvent } from 'react';       // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { useAuth } from '../../lib/auth';                                  // מי אני
import { useModal } from '../../lib/useModal';                              // חלון נגיש: פוקוס, Esc, הקפאת הרקע
import { loginLink, NO_EMAIL, newTeamEmail, removeMember, saveMember, team, type Member } from '../../lib/admin';
import { LoadFailed } from '../../components/LoadFailed';               // "לא הצלחנו לטעון"

export default function Team() {
  return <StaffOnly><TeamInner /></StaffOnly>;
}

const ROLE = { admin: 'מנהלת', editor: 'עורך' } as const;                  // שמות התפקידים בעברית
const seen = (d: string | null) => d ? 'נכנס/ה לאחרונה ' + new Date(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }) : 'עוד לא נכנס/ה'; // מתי נכנס

function TeamInner() {
  const { role, session } = useAuth();                                     // התפקיד שלי
  const isAdmin = role === 'admin';                                        // נחמי?
  const me = session?.user.email?.toLowerCase();                           // המייל שלי
  const [list, setList] = useState<Member[] | null>(null);                 // הצוות
  const [tick, setTick] = useState(0);                                     // רענון אחרי שינוי
  const [edit, setEdit] = useState<Member | 'new' | null>(null);           // מה פתוח לעריכה
  const [link, setLink] = useState<{ link: string; name: string } | null>(null); // קישור שנוצר עכשיו
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null); // הודעה (ok = הצלחה, לא שגיאה)
  const [failed, setFailed] = useState(false);                             // הרשימה לא נטענה
  const [busy, setBusy] = useState<string | null>(null);                   // על מי עובדים עכשיו

  useEffect(() => {                                                        // טוענים את הרשימה
    let alive = true; setFailed(false);
    team().then((l) => { if (alive) setList(l); }, () => { if (alive) { setList(null); setFailed(true); } }); // נכשל → הודעה, לא רשימה ריקה
    return () => { alive = false; };
  }, [tick]);
  const adminIn = !!list?.some((x) => x.role === 'admin' && x.joined);     // נחמי כבר נכנסה?
  const canLink = (m: Member) => isAdmin || m.email === me                 // מי רשאי לשלוח קישור (כמו בשרת):
    || (m.role === 'editor' && !m.can_crm && !m.last_seen)                 // עורך רגיל שעוד לא נכנס
    || (m.role === 'admin' && !adminIn);                                   // הכניסה הראשונה של נחמי

  async function makeLink(m: Member) {                                     // "קישור כניסה"
    setBusy(m.email); setMsg(null); setLink(null);
    try { setLink(await loginLink(m.email)); }
    catch (x) { setMsg({ text: (x as Error).message }); }
    finally { setBusy(null); }
  }

  return (
    <>
      <TopBar title="צוות" />
      <main className="page">
        <p className="note small">כל אחד כאן נכנס לניהול עם קישור אישי שנשלח אליו בוואטסאפ. הקישור עובד פעם אחת ובמשך שעה, ואחרי הכניסה הטלפון נשאר מחובר.</p>
        {msg && <p className={'note' + (msg.ok ? ' ok' : ' err')} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}

        {link && (                                                         // הקישור מוכן – שולחים
          <div className="card team-link" role="status">
            <p><b>קישור כניסה ל{link.name} מוכן</b><br /><small>עובד פעם אחת, במשך שעה</small></p>
            <div className="req-actions">
              <a className="btn small" target="_blank" rel="noopener"
                href={`https://wa.me/?text=${encodeURIComponent(`${link.name}, זה הקישור שלך לכניסה לניהול "הקהילה של נחמי". לוחצים פעם אחת – ונכנסים:\n${link.link}\n\n(אייפון עם האפליקציה מותקנת על המסך: לא ללחוץ – לחיצה ארוכה על הקישור ← העתקה, ואז באפליקציה: ☰ ← כניסת צוות ← להדביק)`)}`}>שליחה בוואטסאפ</a>
              <button className="btn ghost small" onClick={() => navigator.clipboard.writeText(link.link).then(() => setMsg({ text: 'הקישור הועתק ✓', ok: true }), () => setMsg({ text: 'לא הצלחנו להעתיק' }))}>העתקה</button>
              <button className="btn ghost small" onClick={() => setLink(null)}>סגירה</button>
            </div>
          </div>
        )}

        {failed ? <LoadFailed onRetry={() => setTick((t) => t + 1)} /> : !list ? <p className="note">טוען…</p> : (
          <ul className="rows team">
            {list.map((m) => (
              <li key={m.email}>
                <div>
                  <b>{m.display_name}</b>{m.email === me && <small> (את/ה)</small>}
                  <small>{ROLE[m.role]}{m.can_crm || m.role === 'admin' ? ' · לקוחות' : ''} · {seen(m.last_seen)}</small>
                </div>
                <div className="req-actions">
                  {canLink(m) &&                                              // עורך – לעצמו, לעורך חדש, או לכניסה הראשונה של נחמי
                    <button className="btn small" disabled={busy === m.email} onClick={() => makeLink(m)}>{busy === m.email ? 'רגע…' : '🔗 קישור כניסה'}</button>}
                  {isAdmin && m.email !== me && <button className="btn ghost small" onClick={() => setEdit(m)}>עריכה</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {isAdmin && <button className="btn wide" onClick={() => setEdit('new')}>➕ להוסיף לצוות</button>}
        {!isAdmin && <p className="note small">להוספה או שינוי בצוות – פונים לנחמי.</p>}
      </main>

      {edit && <Editor m={edit === 'new' ? null : edit} onClose={() => setEdit(null)}
        onDone={(after) => { setEdit(null); setTick((t) => t + 1); if (after) void makeLink(after); }} />}
    </>
  );
}

function Editor({ m, onClose, onDone }: { m: Member | null; onClose: () => void; onDone: (newOne?: Member) => void }) { // הוספה / עריכה
  const [err, setErr] = useState<string | null>(null);                     // שגיאה
  const [busy, setBusy] = useState(false);                                 // שומר עכשיו
  const box = useRef<HTMLFormElement>(null);                               // החלון
  useModal(true, box, onClose);                                            // פוקוס נכנס, Esc סוגר, חוזרים לכפתור שפתח

  async function save(e: FormEvent<HTMLFormElement>) {                     // שמירה
    e.preventDefault();
    const f = new FormData(e.currentTarget);                               // מה מולא
    const typed = String(f.get('email') ?? '').trim().toLowerCase();       // מייל (לא חובה)
    const row = {
      email: m?.email ?? (typed || newTeamEmail()),                        // בלי מייל → "מייל" פנימי (נכנסים רק בוואטסאפ)
      display_name: String(f.get('name')).trim(),                          // השם
      role: f.get('role') === 'admin' ? 'admin' as const : 'editor' as const, // תפקיד
      can_crm: f.get('crm') === 'on',                                      // גישה ללקוחות
    };
    setBusy(true); setErr(null);
    try { await saveMember(row, !m); onDone(m ? undefined : { ...row, joined: false, last_seen: null }); } // חדש → מיד מכינים לו קישור
    catch (x) { setErr((x as Error).message); setBusy(false); }
  }

  async function remove() {                                                // הסרה מהצוות
    if (!m || !confirm(`להסיר את ${m.display_name} מהצוות? הגישה שלו לניהול תיסגר מיד`)) return;
    setBusy(true);
    try { await removeMember(m.email); onDone(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="member-title" ref={box} tabIndex={-1}> {/* חלון נגיש */}
        <div className="sheet-head"><b id="member-title">{m ? `עריכה: ${m.display_name}` : 'להוסיף לצוות'}</b><button type="button" className="icon-btn" onClick={onClose} aria-label="סגירה">✕</button></div>
        <label className="field">שם<input name="name" required defaultValue={m?.display_name ?? ''} /></label>
        {!m && <label className="field">מייל (לא חובה – אפשר להיכנס גם רק עם קישור בוואטסאפ)<input name="email" type="email" dir="ltr" autoComplete="off" /></label>}
        {m && !m.email.endsWith(NO_EMAIL) && <p className="note small" dir="ltr">{m.email}</p>}
        <label className="field">תפקיד
          <select name="role" defaultValue={m?.role ?? 'editor'}>
            <option value="editor">עורך – מעלה לאישור של נחמי</option>
            <option value="admin">מנהלת – מאשרת ומפרסמת הכול</option>
          </select></label>
        <label className="choice"><input type="checkbox" name="crm" defaultChecked={m?.can_crm ?? false} /> גישה לניהול הלקוחות (כולל תשלומים)</label>
        {err && <p className="note err" role="alert">{err}</p>}
        <button className="btn wide" disabled={busy}>{busy ? 'רגע…' : m ? 'שמירה' : 'הוספה והכנת קישור כניסה'}</button>
        {m && <button type="button" className="link" disabled={busy} onClick={remove}>הסרה מהצוות</button>}
      </form>
    </div>
  );
}
