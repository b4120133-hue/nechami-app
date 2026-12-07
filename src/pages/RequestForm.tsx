// טופס אחד לקהל (שידוכים / יד 2 / ערכת שבת...). המבנה מגיע מ-lib/forms.ts – המסך רק מצייר אותו.
import { useState, type FormEvent } from 'react';                         // כלים של React
import { Navigate, useParams } from 'react-router-dom';                   // סוג הטופס מהכתובת
import { TopBar } from '../components/TopBar';                            // הפס העליון
import { FORMS, ILS, shabbatFor, type Field, type RequestKind, type Values } from '../lib/forms'; // הגדרות הטפסים
import { sendRequest } from '../lib/api';                                 // שליחה למסד
import { shrinkImage } from '../lib/image';                               // הקטנת תמונה

export default function RequestForm() {
  const { kind = '' } = useParams();                                      // איזה טופס
  const def = FORMS[kind as RequestKind];                                 // ההגדרה שלו
  const [v, setV] = useState<Values>({});                                 // מה שהוקלד
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null); // התמונה שצורפה (+תצוגה)
  const [busy, setBusy] = useState(false);                                // שולח עכשיו?
  const [err, setErr] = useState<string | null>(null);                    // הודעת שגיאה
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
    if (missing) { setErr(`חסר: ${missing.label}`); return; }             // מראים מה חסר
    setBusy(true); setErr(null);
    try {
      const data: Values = { ...v };                                      // שאר השדות
      if (price) data.total = price.total;                                // שומרים גם את המחיר שהוצג
      await sendRequest({ kind: def.kind, name: String(f.get('name') ?? ''), phone: String(f.get('phone') ?? ''), data, photo: photo?.blob });
      setSent(true); scrollTo(0, 0);                                      // הצליח → הודעת תודה למעלה
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  }

  if (sent) return (                                                      // ----- אחרי שליחה -----
    <>
      <TopBar title={def.title} />
      <main className="page">
        <div className="done">✅<p>{def.done ?? 'הפרטים התקבלו! נחזור אליכם בהקדם'}</p>
          <p className="note small">מענה תוך 24 שעות בימי עבודה. דחוף: <a href="tel:0504120123">050-4120123</a></p></div>
      </main>
    </>
  );

  return (
    <>
      <TopBar title={def.title} />
      <main className="page">
        {def.rules && <ul className="rules">{def.rules.map((r) => <li key={r}>{r}</li>)}</ul>}   {/* הכללים */}
        {def.kind === 'shabbat_kit' && (                                  // ערכת שבת: לאיזו שבת זה ייכנס
          <p className="pill">הבקשה תיכנס לשבת {shabbatFor().toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</p>
        )}
        <form onSubmit={submit} noValidate>
          {def.fields.map((fd) => <FieldView key={fd.key} f={fd} v={v} set={set} photo={photo?.url} pickPhoto={pickPhoto} />)} {/* השדות */}
          <h2 className="section-title">הפרטים שלכם</h2>
          <label className="field">{def.nameLabel ?? 'שם'}<input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label> {/* שם */}
          <label className="field">טלפון<input name="phone" required inputMode="tel" autoComplete="tel" pattern="[0-9+\- ]{9,15}" /></label> {/* טלפון */}
          <input name="website" tabIndex={-1} autoComplete="off" className="trap" aria-hidden />        {/* מלכודת רובוטים */}
          {price && (                                                     // סיכום מחיר
            <div className="price">
              {price.lines.map(([l, p]) => <div key={l}><span>{l}</span><span>{ILS(p)}</span></div>)}
              <div className="total"><span>סה״כ לתשלום</span><span>{ILS(price.total)}</span></div>
            </div>
          )}
          {err && <p className="err" role="alert">{err}</p>}              {/* שגיאה */}
          <button className="btn wide" disabled={busy}>{busy ? 'שולח…' : 'שליחה'}</button>
        </form>
      </main>
    </>
  );
}

function FieldView({ f, v, set, photo, pickPhoto }: {                    // שדה אחד לפי הסוג שלו
  f: Field; v: Values; set: (k: string, x: Values[string]) => void; photo?: string; pickPhoto: (f?: File) => void;
}) {
  const val = v[f.key];                                                   // הערך הנוכחי
  switch (f.type) {
    case 'text': case 'tel': return (                                     // שורת טקסט
      <label className="field">{f.label}{f.hint && <small>{f.hint}</small>}
        <input type={f.type} value={String(val ?? '')} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} /></label>);
    case 'textarea': return (                                             // טקסט ארוך
      <label className="field">{f.label}{f.hint && <small>{f.hint}</small>}
        <textarea value={String(val ?? '')} placeholder={f.placeholder} maxLength={1500} onChange={(e) => set(f.key, e.target.value)} /></label>);
    case 'number': return (                                               // מספר
      <label className="field">{f.label}
        <input type="number" inputMode="numeric" min={f.min} max={f.max} value={String(val ?? '')} onChange={(e) => set(f.key, e.target.value)} /></label>);
    case 'choice': return (                                               // בחירה אחת – כפתורים
      <fieldset className="field"><legend>{f.label}</legend>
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
            <button type="button" onClick={() => set(f.key, Math.max(0, c - 1))} aria-label="פחות">−</button>
            <span>{c}</span>
            <button type="button" onClick={() => set(f.key, Math.min(20, c + 1))} aria-label="עוד">+</button>
          </div></div>);
    }
    case 'photo': return (                                                // תמונה
      <label className="field photo">{f.label}{f.hint && <small>{f.hint}</small>}
        {photo ? <img src={photo} alt="התמונה שנבחרה" /> : <span className="drop">📷 לבחירת תמונה</span>}
        <input type="file" accept="image/*" onChange={(e) => pickPhoto(e.target.files?.[0])} /></label>);
  }
}
