// כניסת צוות: "כניסה עם גוגל" – בוחרים חשבון ונכנסים. גיבוי: קישור מוואטסאפ או מייל. בלי סיסמאות לזכור.
import { useEffect, useState, type FormEvent } from 'react';                     // כלים של React
import { Navigate } from 'react-router-dom';                          // מחובר כבר → הביתה
import { TopBar } from '../components/TopBar';                        // הפס העליון
import { useAuth } from '../lib/auth';                               // מי מחובר
import { loginWithGoogle, loginWithPastedLink, prepareGoogle, sendLoginCode, verifyLoginCode } from '../lib/login'; // קוד במייל / קישור מודבק

export default function Login() {
  const { session, role, ready } = useAuth();                         // האם כבר מחוברים
  const [email, setEmail] = useState('');                             // המייל
  const [step, setStep] = useState<'email' | 'code'>('email');        // שלב: מייל או קוד
  const [busy, setBusy] = useState(false);                            // עובד עכשיו?
  const [msg, setMsg] = useState<string | null>(null);                // הודעה
  const [gMsg, setGMsg] = useState<string | null>(null);              // הודעה של הכניסה עם גוגל
  const [other, setOther] = useState(false);                          // "דרך אחרת" פתוח?

  useEffect(() => { prepareGoogle().catch(() => {}); }, []);          // טוענים את Google מראש

  async function google() {                                           // "כניסה עם גוגל"
    setBusy(true); setGMsg(null);
    try { await loginWithGoogle(); }                                  // הצליח → המסך מתחלף לבד
    catch (x) { setGMsg((x as Error).message); }
    finally { setBusy(false); }
  }

  if (ready && session) {                                             // כבר מחוברים:
    return role ? <Navigate to="/" replace /> : (                     // מהצוות → הביתה
      <><TopBar title="כניסת צוות" /><main className="page"><p className="note">החשבון הזה עוד לא ברשימת הצוות. אם אתם בצוות – בדקו שיש אינטרנט ולחצו "לרענן". אחרת בקשו מנחמי להוסיף אתכם ולשלוח קישור כניסה</p><p className="login"><button className="btn ghost wide" onClick={() => location.reload()}>🔄 לרענן</button></p></main></> // באפליקציה על המסך אין כפתור רענון – אז נותנים אחד
    );
  }

  async function go(e: FormEvent<HTMLFormElement>) {                  // לחיצה על הכפתור
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? ''); // הקוד (בשלב 2)
    setBusy(true); setMsg(null);
    try {
      if (step === 'email') { await sendLoginCode(email); setStep('code'); setMsg('שלחנו לך מייל. לוחצים בו על הקישור – ונכנסים. אם במייל יש קוד, אפשר להקליד אותו כאן'); } // שלב 1
      else await verifyLoginCode(email, code);                         // שלב 2 – אם נכון, נכנסים אוטומטית
    } catch (x) { setMsg((x as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <TopBar title="כניסת צוות" />
      <main className="page">
        <div className="login">                                         {/* הדרך הרגילה: גוגל */}
          <button type="button" className="btn wide" disabled={busy} onClick={google}>{busy ? 'רגע…' : 'כניסה עם גוגל'}</button>
          <p className="note small">בוחרים את חשבון הג'ימייל – ונכנסים. נשארים מחוברים בטלפון הזה.</p>
          {gMsg && <p className="note err" role="alert">{gMsg}</p>}
          {!other && <button type="button" className="link" onClick={() => setOther(true)}>כניסה בדרך אחרת</button>}
        </div>
        {other && <><form onSubmit={go} className="login">
          <p className="note small">קיבלת קישור כניסה בוואטסאפ? פשוט לוחצים עליו – ונכנסים. אפשר גם להיכנס עם מייל:</p> {/* גיבוי: קישור ממסך "צוות" */}
          <label className="field">המייל שלך
            <input type="email" required autoComplete="email" dir="ltr" value={email} disabled={step === 'code'}
              onChange={(e) => setEmail(e.target.value)} /></label>
          {step === 'code' && (
            <label className="field">קוד מהמייל (אם יש)
              <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" dir="ltr" autoFocus /></label>
          )}
          {msg && <p className="note small" role="status">{msg}</p>}
          <button className="btn wide" disabled={busy}>{busy ? 'רגע…' : step === 'email' ? 'שליחת מייל כניסה' : 'כניסה עם קוד'}</button>
          {step === 'code' && <button type="button" className="link" onClick={() => { setStep('email'); setMsg(null); }}>מייל אחר / קוד חדש</button>}
        </form>
        <PasteLink /></>}                                                    {/* אייפון: האפליקציה על המסך לא נפתחת מהקישור */}
      </main>
    </>
  );
}

function PasteLink() {                                                  // "הדבקת קישור כניסה"
  const [open, setOpen] = useState(false);                              // פתוח?
  const [msg, setMsg] = useState<string | null>(null);                  // שגיאה
  const [busy, setBusy] = useState(false);                              // עובד עכשיו?
  async function go(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await loginWithPastedLink(String(new FormData(e.currentTarget).get('link') ?? '')); } // הצליח → המסך מתחלף לבד
    catch (x) { setMsg((x as Error).message); }
    finally { setBusy(false); }
  }
  if (!open) return <p className="login"><button className="link" onClick={() => setOpen(true)}>אייפון עם האפליקציה על המסך? להדביק כאן את הקישור</button></p>;
  return (
    <form onSubmit={go} className="login">
      <p className="note small">בוואטסאפ לא לוחצים על הקישור (הוא נפתח ב-Safari ונגמר). לוחצים עליו לחיצה ארוכה ← "העתקה", ומדביקים כאן:</p>
      <label className="field">הקישור מהוואטסאפ
        <input name="link" required dir="ltr" autoComplete="off" /></label>
      {msg && <p className="note err" role="alert">{msg}</p>}
      <button className="btn wide" disabled={busy}>{busy ? 'רגע…' : 'כניסה עם הקישור'}</button>
    </form>
  );
}
