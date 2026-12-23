// מסך ההגרלה לקהל: מה הפרס, הרשמה (שם וטלפון), ואז הקישור האישי לשיתוף וכמה כרטיסים יש.
import { useEffect, useState, type FormEvent } from 'react';     // כלים של React
import { TopBar } from '../components/TopBar';                   // הפס העליון
import { joinRaffle, myCode, myTickets, raffleInfo, shareLink, type RaffleInfo } from '../lib/raffle';
import { useAuth } from '../lib/auth';                           // צוות רואה גם כשסגור
import { inApp, rememberAfterInstall } from '../lib/install';     // הרשמה רק מתוך האפליקציה המותקנת
import { InstallButton } from '../components/InstallButton';     // הורדה / הסבר לאייפון ולאנדרואיד

export default function Raffle() {
  const { role } = useAuth();
  const [info, setInfo] = useState<RaffleInfo | null>(null);     // פרטי ההגרלה
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState<string | null>(myCode);       // כבר נרשמה בטלפון הזה?
  const [mine, setMine] = useState<{ friends: number; tickets: number } | null>(null); // הכרטיסים שלה
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [copied, setCopied] = useState(false);

  useEffect(() => { raffleInfo().then(setInfo, () => setFailed(true)); }, []);
  useEffect(() => { if (code) myTickets(code).then(setMine, () => {}); }, [code]); // מתעדכן בכל כניסה

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null);
    const f = new FormData(e.currentTarget);
    if (f.get('website')) return;                                 // מלכודת לרובוטים
    setBusy(true);
    try { setCode(await joinRaffle(String(f.get('name') ?? ''), String(f.get('phone') ?? ''))); }
    catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  const link = code ? shareLink(code) : '';
  const msg = info ? `${info.title}${info.prize ? ` – ${info.prize}` : ''}\nנכנסים לקהילה של נחמי דרך הקישור שלי:\n${link}` : link; // ההודעה לשיתוף
  async function copy() { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }

  return (
    <>
      <TopBar title="הגרלה" />
      <main className="page raffle-page">
        {!info ? <p className="note">{failed ? 'אין חיבור כרגע. נסו שוב בעוד רגע' : 'טוען…'}</p> : <>
          <h2 className="section-title">{info.title}</h2>
          {info.prize && <p className="raffle-prize">{info.prize}</p>}
          {info.ends_at && <p className="note small">ההגרלה פתוחה עד {new Date(info.ends_at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' })}</p>}
          {!info.open && <p className="note" role="status">ההגרלה עוד לא פתוחה{role ? ' (צוות: זו תצוגה מקדימה)' : ''}</p>}
          {code ? (                                               // ----- כבר רשומה -----
            <section className="missing" aria-label="הקישור שלך">
              <p><b>נרשמת להגרלה!</b><br />משתפים את הקישור האישי. על כל מי שנכנס דרכו ונרשם להגרלה בעצמו – עוד {info.per_friend} כרטיסים.</p>
              {mine && <div className="kpis two"><div><b>{mine.tickets}</b><span>כרטיסים שלך</span></div><div><b>{mine.friends}</b><span>נרשמו דרכך</span></div></div>}
              <p className="raffle-link" dir="ltr">{link}</p>
              <a className="btn wide" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener">לשתף בוואטסאפ</a>
              <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={copy}>{copied ? 'הועתק ✓' : 'להעתיק את הקישור'}</button>
            </section>
          ) : info.open && !inApp() && !role ? (                  // ----- בדפדפן: קודם מורידים את האפליקציה -----
            <section aria-label="הרשמה מהאפליקציה">
              {(rememberAfterInstall('/raffle'), null)}             {/* בפתיחה הראשונה מהאפליקציה – ישר להגרלה */}
              <p className="lead">נרשמים להגרלה רק מתוך האפליקציה של הקהילה</p>
              <ol className="rules">
                <li>מורידים את האפליקציה לטלפון (הכפתור למטה, חצי דקה)</li>
                <li>פותחים אותה מהמסך של הטלפון</li>
                <li>נרשמים להגרלה עם שם וטלפון</li>
              </ol>
              <InstallButton />                                     {/* הורדה / הסבר */}
              <p className="note small">מהמחשב אי אפשר. פותחים את הקישור בטלפון.</p>
            </section>
          ) : info.open && !inApp() && !role ? (                  // ----- בדפדפן: קודם מורידים את האפליקציה -----
            <section aria-label="הרשמה מהאפליקציה">
              {(rememberAfterInstall('/raffle'), null)}             {/* בפתיחה הראשונה מהאפליקציה – ישר להגרלה */}
              <p className="lead">🎁 נרשמים להגרלה רק מתוך האפליקציה של הקהילה</p>
              <ol className="rules">
                <li>מורידים את האפליקציה לטלפון (הכפתור למטה, חצי דקה)</li>
                <li>פותחים אותה מהמסך של הטלפון</li>
                <li>נרשמים להגרלה עם שם וטלפון</li>
              </ol>
              <InstallButton />                                     {/* הורדה / הסבר */}
              <p className="note small">מהמחשב אי אפשר. פותחים את הקישור בטלפון.</p>
            </section>
          ) : info.open ? (                                       // ----- הרשמה -----
            <form onSubmit={submit} noValidate>
              <p className="note small">נרשמים פעם אחת ומקבלים {info.per_signup} {info.per_signup === 1 ? 'כרטיס' : 'כרטיסים'}. אחר כך מקבלים קישור אישי: על כל מי שנרשם דרכו – עוד {info.per_friend}.</p>
              <label className="field">שם<input name="name" autoComplete="name" required minLength={2} maxLength={60} /></label>
              <label className="field">טלפון (לעדכון אם זכית)<input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required placeholder="05X-XXXXXXX" /></label>
              <input name="website" tabIndex={-1} autoComplete="off" className="trap" aria-hidden />
              {err && <p className="err" role="alert">{err}</p>}
              <button className="btn wide" disabled={busy}>{busy ? 'רגע…' : 'להירשם להגרלה'}</button>
              <p className="note small">הטלפון נשמר רק לצורך ההגרלה, ואף אחד מהקהל לא רואה אותו.</p>
            </form>
          ) : null}
          {info.rules && <details className="help-sec" style={{ marginTop: 14 }}><summary>תקנון</summary><p style={{ whiteSpace: 'pre-line' }}>{info.rules}</p></details>}
        </>}
      </main>
    </>
  );
}
