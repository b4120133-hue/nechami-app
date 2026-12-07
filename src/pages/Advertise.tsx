// טופס בקשת פרסום: הקהל ממלא, זה נשמר במסד, ונחמי רואה את זה אצלה.
import { useState, type FormEvent } from 'react';             // כלים של React
import { TopBar } from '../components/TopBar';                // הפס העליון
import { sendAdRequest } from '../lib/api';                   // שמירה במסד

export default function Advertise() {
  const [sent, setSent] = useState(false);                    // האם נשלח בהצלחה
  const [busy, setBusy] = useState(false);                    // האם שולח עכשיו
  const [err, setErr] = useState<string | null>(null);        // הודעת שגיאה

  async function submit(e: FormEvent<HTMLFormElement>) {      // לחיצה על "שליחה"
    e.preventDefault();                                       // לא לרענן את הדף
    const f = new FormData(e.currentTarget);                  // הערכים מהטופס
    if (f.get('website')) return;                             // 🛡️ מלכודת לרובוטים: שדה נסתר שאדם לא ממלא
    setBusy(true); setErr(null);                              // מתחילים
    try {
      await sendAdRequest({                                   // שולחים למסד
        name: String(f.get('name') ?? '').trim(),             // שם
        phone: String(f.get('phone') ?? '').replace(/[^\d+]/g, ''), // טלפון – רק ספרות
        business: String(f.get('business') ?? '').trim() || null, // עסק (לא חובה)
        message: String(f.get('message') ?? '').trim() || null,   // הודעה (לא חובה)
      });
      setSent(true);                                          // הצליח
    } catch (x) { setErr((x as Error).message); }             // נכשל – מציג למה
    finally { setBusy(false); }                               // סיום
  }

  return (
    <>
      <TopBar title="פרסום בקהילה" />
      <main className="page" style={{ paddingTop: 14 }}>
        {sent ? (
          <p className="note" style={{ fontSize: 20 }}>✅ הבקשה התקבלה! נחמי תחזור אליכם בהקדם</p> // אישור שליחה
        ) : (
          <form onSubmit={submit}>
            <p>ספרו לנו מה תרצו לפרסם, ונחזור אליכם.</p>
            <label className="field">שם<input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label>                    {/* שם (חובה) */}
            <label className="field">טלפון<input name="phone" required inputMode="tel" pattern="[0-9+\- ]{9,15}" autoComplete="tel" /></label> {/* טלפון (חובה) */}
            <label className="field">שם העסק<input name="business" maxLength={120} /></label>                                                  {/* עסק */}
            <label className="field">מה תרצו לפרסם?<textarea name="message" maxLength={1500} /></label>                                        {/* פרטים */}
            <input name="website" tabIndex={-1} autoComplete="off" className="trap" aria-hidden /> {/* מלכודת רובוטים (נסתר בלי להזיז את הדף) */}
            {err && <p className="note" role="alert">{err}</p>}                                                                              {/* שגיאה */}
            <button className="btn wide" disabled={busy}>{busy ? 'שולח…' : 'שליחה'}</button>                                                {/* שליחה */}
          </form>
        )}
      </main>
    </>
  );
}
