// טופס אחד לקהל (שידוכים / יד 2 / ערכת שבת...). המבנה מגיע מ-lib/forms.ts – המסך רק מצייר אותו.
import { useState, type FormEvent } from 'react';                         // כלים של React
import { Navigate, useParams } from 'react-router-dom';                   // סוג הטופס מהכתובת
import { TopBar } from '../components/TopBar';                            // הפס העליון
import { FORMS, ILS, shabbatFor, type Field, type RequestKind, type Values } from '../lib/forms'; // הגדרות הטפסים
import { sendRequest } from '../lib/api';                                 // שליחה למסד
import { shrinkImage } from '../lib/image';                               // הקטנת תמונה
import { inApp, rememberAfterInstall } from '../lib/install';            // רק מתוך האפליקציה
import { InstallButton } from '../components/InstallButton';             // כפתור ההורדה
import { prayerSent } from '../components/PrayerPopup';                 // שלחה שמות → החלון לא קופץ יותר

export default function RequestForm() {
  const { kind = '' } = useParams();                                      // איזה טופס
  const def = FORMS[kind as RequestKind];                                 // ההגדרה שלו
  const [v, setV] = useState<Values>({});                                 // מה שהוקלד
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null); // התמונה שצורפה (+תצוגה)
  const [busy, setBusy] = useState(false);                                // שולח עכשיו?
  const [err, setErr] = useState<string | null>(null);                    // הודעת שגיאה
  const [bad, setBad] = useState<string | null>(null);                    // איזה שדה חסר / שגוי (מסומן ומוקרא)
  const [sent, setSent] = useState(false);                                // נשלח בהצלחה?

  if (!def) return <Navigate to="/publish" replace />;                    // כתובת לא מוכרת → למסך הטפסים

  const set = (k: string, val: Values[string]) => setV((o) => ({ ...o, [k]: val })); // עדכון שדה אחד
  const price = def.price?.(v);                                           // מחיר (אם הטופס בתשלום)

  async function pickPhoto(file?: File) {                                 // בחירת תמונה
    if (!file) return;
    try { const blob = await shrinkImage(file); setPhoto({ blob, url: URL.createObjectURL(blob) }); setErr(null); } // מקטינים ומציגים
    catch (e) { setErr((e as Error).message); }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {                  // לחיצה על "שליחה"
    e.preventDefault();                                                   // לא לרענן את הדף
    const f = new FormData(e.currentTarget);                              // שם, טלפון ומלכודת
    if (f.get('website')) return;                                         // מלכודת לרובוטים
    const missing = def.fields.find((x) =>                                // שדה חובה שלא מולא?
      'required' in x && x.required && (x.type === 'photo' ? !photo : !String(v[x.key] ?? '').trim()));
    const name = String(f.get('name') ?? '').trim();                      // השם שהוקלד
    const phone = String(f.get('phone') ?? '').replace(/[^\d+]/g, '');   // הטלפון בספרות בלבד (כמו שנשמר במסד)
    const problem = missing ? { key: missing.key, text: `חסר: ${missing.label}` } // מה לא בסדר, לפי הסדר בטופס
      : def.anon ? null                                                   // אנונימי – בלי שם וטלפון
      : name.length < 2 ? { key: 'name', text: `חסר: ${def.nameLabel ?? 'שם'}` }  // שם ריק
      : !/^[0-9+]{9,15}$/.test(phone) ? { key: 'phone', text: 'מספר הטלפון לא תקין' } : null; // טלפון קצר / ריק
    if (problem) {                                                        // מראים מה חסר – ומקפיצים אליו
      setErr(problem.text); setBad(problem.key);
      const box = document.getElementById(`f-${problem.key}`);            // השדה (או קבוצת הכפתורים)
      (box?.matches('input, textarea, select') ? box : box?.querySelector<HTMLElement>('button, input'))?.focus(); // הפוקוס עובר אליו
      return;
    }
    setBusy(true); setErr(null); setBad(null);
    try {
      const data: Values = { ...v };                                      // שאר השדות
      if (price) data.total = price.total;                                // שומרים גם את המחיר שהוצג
      await sendRequest({ kind: def.kind, name: String(f.get('name') ?? ''), phone: String(f.get('phone') ?? ''), data, photo: photo?.blob });
      if (def.kind === 'prayer_names') prayerSent();                      // שמות לתפילה נשלחו → בלי חלון קופץ
      setSent(true); scrollTo(0, 0);                                      // הצליח → הודעת תודה למעלה
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  }

  if (sent) return (                                                      // ----- אחרי שליחה -----
    <>
      <TopBar title={def.title} />
      <main className="page">
        <div className="done"><p>{def.done ?? 'הפרטים התקבלו! נחזור אליכם בהקדם'}</p>
          {!def.anon && <p className="note small">מענה תוך 24 שעות בימי עבודה. דחוף: <a href="tel:0504120123">050-4120123</a></p>}</div> {/* טופס אנונימי – אין "נחזור אליכם" */}
      </main>
    </>
  );

  if (def.appOnly && !inApp()) {                                          // ----- טופס שרק באפליקציה -----
    rememberAfterInstall('/publish/' + def.kind);                         // בפתיחה מהאפליקציה – ישר לכאן
    return (
      <>
        <TopBar title={def.title} />
        <main className="page">
          <p className="lead">שליחת {def.title} – רק מתוך האפליקציה של הקהילה</p>
          <ol className="rules">
            <li>מורידים את האפליקציה לטלפון (הכפתור למטה, חצי דקה)</li>
            <li>פותחים אותה מהמסך של הטלפון</li>
            <li>במסך הבית לוחצים על הכפתור הזהוב „{def.title}”</li>
          </ol>
          <InstallButton />                                               {/* הורדה / הסבר לאייפון ולאנדרואיד */}
          <p className="note small">מהמחשב אי אפשר. פותחים את הקישור בטלפון.</p>
        </main>
      </>
    );
  }

  return (
    <>
      <TopBar title={def.title} />
      <main className="page">
        <div className={'form-box form-' + def.kind}>              {/* שמות לתפילה: הכול על כרטיס זהב אחד */}
        {def.rules && <ul className="rules">{def.rules.map((r) => <li key={r}>{r}</li>)}</ul>}   {/* הכללים */}
        {def.kind === 'shabbat_kit' && (                                  // ערכת שבת: לאיזו שבת זה ייכנס
          <p className="pill">הבקשה תיכנס לשבת {shabbatFor().toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</p>
        )}
        <form onSubmit={submit} noValidate>
          {def.fields.map((fd) => <FieldView key={fd.key} f={fd} v={v} set={set} photo={photo?.url} pickPhoto={pickPhoto} bad={bad === fd.key} />)} {/* השדות */}
          {!def.anon && <>                                                {/* טופס אנונימי – בלי פרטים */}
          <h2 className="section-title">הפרטים שלכם</h2>
          <label className="field">{def.nameLabel ?? 'שם'}<input name="name" id="f-name" required minLength={2} maxLength={80} autoComplete="name" {...invalid(bad === 'name')} /></label> {/* שם */}
          <label className="field">טלפון<input name="phone" id="f-phone" type="tel" required inputMode="tel" autoComplete="tel" pattern="[0-9+\- ]{9,15}" {...invalid(bad === 'phone')} /></label> {/* טלפון */}
          </>}
          <input name="website" tabIndex={-1} autoComplete="off" className="trap" aria-hidden />        {/* מלכודת רובוטים */}
          {price && (                                                     // סיכום מחיר
            <div className="price">
              {price.lines.map(([l, p]) => <div key={l}><span>{l}</span><span>{ILS(p)}</span></div>)}
              <div className="total"><span>סה״כ לתשלום</span><span>{ILS(price.total)}</span></div>
            </div>
          )}
          {err && <p className="err" role="alert" id="form-err">{err}</p>} {/* שגיאה (מחוברת לשדה שחסר) */}
          <button className="btn wide" disabled={busy}>{busy ? 'שולח…' : 'שליחה'}</button>
        </form>
        </div>
      </main>
    </>
  );
}

const invalid = (on: boolean) =>                                          // סימון שדה שגוי לקורא מסך + קישור להודעה
  on ? { 'aria-invalid': true, 'aria-describedby': 'form-err' } as const : {};

function FieldView({ f, v, set, photo, pickPhoto, bad }: {               // שדה אחד לפי הסוג שלו
  f: Field; v: Values; set: (k: string, x: Values[string]) => void; photo?: string; pickPhoto: (f?: File) => void; bad: boolean;
}) {
  const val = v[f.key];                                                   // הערך הנוכחי
  const id = `f-${f.key}`;                                                // מזהה – כדי לקפוץ לשדה כשהוא חסר
  switch (f.type) {
    case 'text': case 'tel': return (                                     // שורת טקסט
      <label className="field">{f.label}{f.hint && <small>{f.hint}</small>}
        <input id={id} type={f.type} value={String(val ?? '')} placeholder={f.placeholder} required={f.required} {...invalid(bad)} onChange={(e) => set(f.key, e.target.value)} /></label>);
    case 'textarea': return (                                             // טקסט ארוך
      <label className="field">{f.label}{f.hint && <small>{f.hint}</small>}
        <textarea id={id} value={String(val ?? '')} placeholder={f.placeholder} maxLength={1500} required={f.required} {...invalid(bad)} onChange={(e) => set(f.key, e.target.value)} /></label>);
    case 'number': return (                                               // מספר
      <label className="field">{f.label}
        <input id={id} type="number" inputMode="numeric" min={f.min} max={f.max} value={String(val ?? '')} required={f.required} {...invalid(bad)} onChange={(e) => set(f.key, e.target.value)} /></label>);
    case 'choice': return (                                               // בחירה אחת – כפתורים
      <fieldset className={'field' + (bad ? ' bad' : '')} id={id} aria-describedby={bad ? 'form-err' : undefined}><legend>{f.label}</legend> {/* קבוצה שחסרה בה בחירה – מסומנת */}
        <div className="chips">{f.options.map((o) => (
          <button type="button" key={o.value} className={'chip' + (val === o.value ? ' on' : '')} aria-pressed={val === o.value}
            onClick={() => set(f.key, o.value)}>{o.label}{o.hint && <small>{o.hint}</small>}</button>))}</div></fieldset>);
    case 'multi': {                                                       // כמה בחירות
      const arr = Array.isArray(val) ? val : [];
      return (
        <fieldset className="field"><legend>{f.label}</legend>
          <div className="chips">{f.options.map((o) => {
            const on = arr.includes(o);
            return <button type="button" key={o} className={'chip' + (on ? ' on' : '')} aria-pressed={on}
              onClick={() => set(f.key, on ? arr.filter((x) => x !== o) : [...arr, o])}>{o}</button>;
          })}</div></fieldset>);
    }
    case 'counter': {                                                     // כמות − / +
      const c = Number(val) || 0;
      return (
        <div className="field counter"><div><b>{f.label}</b> · {ILS(f.price)}{f.hint && <small>{f.hint}</small>}</div>
          <div className="stepper">
            <button type="button" onClick={() => set(f.key, Math.max(0, c - 1))} aria-label={`פחות ${f.label}`}>−</button> {/* קורא מסך יודע על מה */}
            <span aria-live="polite">{c}</span>                                                  {/* הכמות החדשה מוקראת */}
            <button type="button" onClick={() => set(f.key, Math.min(20, c + 1))} aria-label={`עוד ${f.label}`}>+</button>
          </div></div>);
    }
    case 'photo': return (                                                // תמונה
      <label className="field photo">{f.label}{f.hint && <small>{f.hint}</small>}
        {photo ? <img src={photo} alt="התמונה שנבחרה" /> : <span className="drop">לבחירת תמונה</span>}
        <input id={id} type="file" accept="image/*" {...invalid(bad)} onChange={(e) => pickPhoto(e.target.files?.[0])} /></label>);
  }
}
