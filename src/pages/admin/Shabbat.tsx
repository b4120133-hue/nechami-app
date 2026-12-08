// "🕯️ זמני שבת": פוסטר מוכן לסטטוס לשבת הקרובה, לפי הערים שבוחרים. במקום הפקודה "זמני שבת" בבוט.
// הבחירה (ערים, ר"ת) נשמרת בטלפון. לוחצים "להכין" → רואים את הפוסטר + הזמנים כטקסט לבדיקה → "לשתף לסטטוס" / "לשמור".
import { useEffect, useRef, useState } from 'react';                         // כלים של React
import { TopBar } from '../../components/TopBar';                            // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                      // רק צוות
import { CITIES, DEFAULT_CITIES, shabbatTimes, type ShabbatTimes } from '../../lib/shabbat'; // הזמנים
import { drawShabbatPoster } from '../../lib/shabbat-poster';                // הציור

const KEY = 'shabbatPrefs';                                                   // הבחירה נשמרת בטלפון
type Prefs = { cities: string[]; rt: boolean };
const load = (): Prefs => { try { const p = JSON.parse(localStorage.getItem(KEY) ?? ''); if (Array.isArray(p.cities)) return { cities: p.cities, rt: !!p.rt }; } catch { /* אין */ } return { cities: DEFAULT_CITIES, rt: false }; };

export default function Shabbat() {
  return <StaffOnly><ShabbatInner /></StaffOnly>;                             // כל הצוות (נחמי ועורכים)
}

function ShabbatInner() {
  const [prefs, setPrefs] = useState<Prefs>(load);                            // ערים + ר"ת
  const [busy, setBusy] = useState(false);                                    // מכין
  const [err, setErr] = useState<string | null>(null);                        // שגיאה ברורה
  const [times, setTimes] = useState<ShabbatTimes | null>(null);              // הזמנים שהתקבלו
  const [file, setFile] = useState<File | null>(null);                        // הפוסטר המוכן
  const [url, setUrl] = useState<string | null>(null);                        // תצוגה מקדימה
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []); // ניקוי ביציאה

  function toggle(name: string) {                                             // סימון / ביטול עיר (שומר על הסדר של הרשימה)
    setPrefs((p) => { const on = p.cities.includes(name);
      const cities = on ? p.cities.filter((c) => c !== name) : CITIES.map((c) => c.name).filter((c) => c === name || p.cities.includes(c));
      const next = { ...p, cities }; localStorage.setItem(KEY, JSON.stringify(next)); return next; });
    setFile(null); setTimes(null);                                            // שינוי → מכינים מחדש
  }
  function setRT(rt: boolean) { setPrefs((p) => { const n = { ...p, rt }; localStorage.setItem(KEY, JSON.stringify(n)); return n; }); setFile(null); setTimes(null); }

  async function make() {                                                     // "להכין את הפוסטר"
    setBusy(true); setErr(null); setFile(null);
    try {
      const t = await shabbatTimes(prefs.cities, prefs.rt);                   // הזמנים (נבדקים מול השקיעה)
      const blob = await drawShabbatPoster(t, `${import.meta.env.BASE_URL}logo.png`); // הציור
      const f = new File([blob], `זמני שבת${t.parasha ? ' – ' + t.parasha : ''}.png`, { type: 'image/png' });
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(f); setUrl(urlRef.current); setTimes(t); setFile(f);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  async function share() {                                                    // לסטטוס בוואטסאפ (חלון השיתוף של הטלפון)
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* ביטלה */ } }
    else save();                                                              // מחשב: שומרים, ומעלים ידנית
  }
  function save() {                                                           // שמירה לטלפון / למחשב
    if (!file || !url) return;
    const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
  }

  return (
    <>
      <TopBar title="זמני שבת" />
      <main className="page" style={{ paddingTop: 14 }}>
        <p className="note small" style={{ padding: '4px 0 12px' }}>פוסטר לסטטוס לשבת הקרובה. בוחרים ערים ולוחצים „להכין”.</p>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ marginBottom: 8 }}>ערים ({prefs.cities.length})</legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {CITIES.map((c) => (
              <label key={c.name} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '8px 12px', borderRadius: 999, border: '1.5px solid #ffffff40', minHeight: 44 }}>
                <input type="checkbox" checked={prefs.cities.includes(c.name)} onChange={() => toggle(c.name)} /> {c.name}
              </label>))}
          </div>
        </fieldset>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0 16px', minHeight: 44 }}>
          <input type="checkbox" checked={prefs.rt} onChange={(e) => setRT(e.target.checked)} /> להוסיף עמודת רבנו תם (72 דקות)</label>
        <button className="btn wide" disabled={busy || !prefs.cities.length} onClick={make}>{busy ? 'מכין…' : '🕯️ להכין את הפוסטר'}</button>
        {err && <p className="err" role="alert">{err}</p>}                     {/* שגיאה מוכרזת */}
        {file && url && times && (
          <section style={{ marginTop: 18 }} aria-label="הפוסטר המוכן">
            <img src={url} alt={`זמני שבת ${times.parasha ?? ''}`} style={{ width: '100%', borderRadius: 18 }} />
            <table style={{ width: '100%', marginTop: 12, borderCollapse: 'collapse' }} aria-label="הזמנים לבדיקה">
              <caption className="note small" style={{ padding: '0 0 6px' }}>{times.parasha} · {times.hebrew}{times.notes.length ? ` · ${times.notes.join(' · ')}` : ''} · לבדיקה לפני שמפרסמים</caption>
              <thead><tr><th style={{ textAlign: 'right' }}>עיר</th><th>כניסה</th><th>צאת</th>{prefs.rt && <th>ר״ת</th>}</tr></thead>
              <tbody>{times.cities.map((c) => <tr key={c.city}><td>{c.city}</td><td style={{ textAlign: 'center' }}>{c.candles}</td><td style={{ textAlign: 'center' }}>{c.havdalah}</td>{prefs.rt && <td style={{ textAlign: 'center' }}>{c.rt}</td>}</tr>)}</tbody>
            </table>
            <button className="btn wide" style={{ marginTop: 14 }} onClick={share}>📲 לשתף לסטטוס</button>
            <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={save}>⬇️ לשמור</button>
          </section>)}
      </main>
    </>
  );
}
