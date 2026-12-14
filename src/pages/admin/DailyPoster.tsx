// הדף היומי לסטטוס: מזג אוויר. הדף מוכן מיד כשנכנסים; אפשר להחליף יום וערים (הערים נשמרות בטלפון).
import { useEffect, useRef, useState } from 'react';
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { addDay, forecast, ilToday, W_CITIES, W_DEFAULT } from '../../lib/weather';
import { markShared } from '../../lib/shared';
import { drawWeather } from '../../lib/daily-posters';
import { ilLocal } from '../../lib/schedule';

const BASE = import.meta.env.BASE_URL;
const KINDS = {                                                             // סוגי הדפים (בינתיים אחד)
  weather: { title: 'מזג אוויר', cities: W_CITIES.map(([n]) => n), def: W_DEFAULT, make: async (c: string[], d: string) => drawWeather(await forecast(c, d), `${BASE}logo.png`, `${BASE}nechamit.jpg`) },
};
export default function DailyPoster() {
  return <StaffOnly><Inner kind="weather" /></StaffOnly>;
}
function Inner({ kind }: { kind: keyof typeof KINDS }) {
  const k = KINDS[kind], store = 'daily:' + kind;
  const [cities, setCities] = useState<string[]>(() => { try { const l = (JSON.parse(localStorage.getItem(store) ?? '') as string[]).filter((c) => k.cities.includes(c)); if (l.length) return l; } catch { /* אין */ } return k.def; });
  const [plus, setPlus] = useState(kind === 'weather' && +ilLocal(new Date()).slice(11, 13) >= 12 ? 1 : 0); // מזג אוויר: מהצהריים – התחזית למחר
  const [out, setOut] = useState<{ file: File; url: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);                                      // "לנסות שוב"
  const last = useRef<string | null>(null);                                 // תצוגה קודמת (לניקוי מהזיכרון)
  useEffect(() => () => { if (last.current) URL.revokeObjectURL(last.current); }, []);
  useEffect(() => {                                                         // כל שינוי → מכינים מחדש
    let alive = true; setOut(null); setErr(null);
    if (!cities.length) { setErr('בוחרים לפחות עיר אחת'); return; }
    const d = addDay(ilToday(), plus);
    k.make(cities, d).then((b) => {
      if (!alive) return;                                                   // בינתיים נבחר משהו אחר
      const file = new File([b], `${k.title} ${d.split('-').reverse().join('.')}.jpg`, { type: 'image/jpeg' });
      if (last.current) URL.revokeObjectURL(last.current);
      last.current = URL.createObjectURL(file); setOut({ file, url: last.current });
    }, (e) => alive && setErr((e as Error).message));
    return () => { alive = false; };
  }, [cities, plus, tick, k]);
  const toggle = (n: string) => setCities((l) => { const next = k.cities.filter((c) => (c === n ? !l.includes(c) : l.includes(c))); localStorage.setItem(store, JSON.stringify(next)); return next; });
  const save = () => { if (!out) return; const a = document.createElement('a'); a.href = out.url; a.download = out.file.name; a.click(); };
  async function share() {                                                  // חלון השיתוף של הטלפון; במחשב – שמירה
    if (!out) return;
    if (navigator.canShare?.({ files: [out.file] })) { try { await navigator.share({ files: [out.file] }); markShared(kind); } catch { /* ביטלה */ } } else save();
  }
  return (
    <>
      <TopBar title={k.title} />
      <main className="page" style={{ paddingTop: 14 }}>
        <div className="tabs">{['היום', 'מחר'].map((l, i) => <button key={l} className={'tab' + (i === plus ? ' on' : '')} aria-pressed={i === plus} onClick={() => setPlus(i)}>{l}</button>)}</div>
        {err ? <><p className="err" role="alert">{err}</p><button className="btn ghost wide" onClick={() => setTick((t) => t + 1)}>לנסות שוב</button></>
          : !out ? <p className="note" role="status">מכין את הדף…</p> : <>
            <button className="btn wide" onClick={share}>לשתף לסטטוס</button>
            <img src={out.url} alt={`${k.title}, ${plus ? 'מחר' : 'היום'}`} style={{ width: '100%', borderRadius: 18, margin: '12px 0' }} />
            <button className="btn ghost wide" onClick={save}>לשמור בטלפון</button></>}
        <details className="help-sec" style={{ marginTop: 14 }}><summary>לבחור ערים ({cities.length})</summary>
          <div className="help-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {k.cities.map((c) => <label key={c} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '8px 12px', borderRadius: 999, border: '1.5px solid #ffffff40', minHeight: 44 }}>
              <input type="checkbox" checked={cities.includes(c)} onChange={() => toggle(c)} /> {c}</label>)}
          </div></details>
      </main>
    </>
  );
}
