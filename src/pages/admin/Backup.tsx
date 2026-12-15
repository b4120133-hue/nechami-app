// גיבוי לדרייב (רק מנהלת): לוחצים, מאשרים את גוגל, וכל מה שחדש מאז הפעם הקודמת מועתק לתיקייה בדרייב.
import { useRef, useState } from 'react';                         // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { runBackup, type Progress } from '../../lib/backup';
import { prepareDrive } from '../../lib/drive';                  // טוענים את גוגל מראש (שהחלון לא ייחסם)

export default function Backup() { prepareDrive(); return <StaffOnly admin><Inner /></StaffOnly>; }

const mb = (b: number) => `${Math.round(b / 1048576)}MB`;
function Inner() {
  const [p, setP] = useState<Progress | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const stopped = useRef(false);
  async function go() {
    setErr(null); setBusy(true); stopped.current = false;
    try { await runBackup(setP, () => stopped.current); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  return (
    <>
      <TopBar title="💾 גיבוי לדרייב" />
      <main className="page">
        <p className="note">כל הסרטונים, התמונות והנתונים של האפליקציה נשמרים בתיקייה <b>"גיבוי – הקהילה של נחמי"</b> בדרייב של מי שמאשר בחלון של גוגל. בפעם הראשונה זה לוקח זמן. אחר כך מועתק רק מה שחדש.</p>
        <p className="note small">כדאי מחשב עם אינטרנט יציב. לא סוגרים את הדף עד הסוף. נעצר באמצע? לוחצים שוב, והגיבוי ממשיך מאיפה שעצר.</p>
        {err && <p className="err" role="alert">{err}</p>}
        {!busy ? <button className="btn wide" onClick={go}>💾 לגבות עכשיו</button>
          : <button className="btn ghost wide" onClick={() => { stopped.current = true; }}>לעצור</button>}
        {p && <section className="missing" role="status" aria-live="polite">
          <p><b>{p.stage}</b></p>
          {p.total > 0 && <><progress max={p.total} value={p.done} style={{ width: '100%' }} /><p className="note small">{p.done} מתוך {p.total} קבצים · {mb(p.bytes)} · {p.skipped} כבר היו מגובים</p></>}
          {!!p.failed.length && <details><summary>{p.failed.length} לא הועתקו</summary><ul className="plain">{p.failed.map((f) => <li key={f} dir="ltr">{f}</li>)}</ul></details>}
        </section>}
      </main>
    </>
  );
}
