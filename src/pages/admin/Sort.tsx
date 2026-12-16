// "למיון" (נחמי): הסרטונים שיודי העלה, אחד-אחד. לכל אחד: שם, פינה → לשמור בפינה / לפרסם עכשיו, או לזבל.
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { Link } from 'react-router-dom';
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { MediaView } from '../../components/MediaView';                    // הנגן
import { useCached } from '../../lib/cache';
import { getCorners } from '../../lib/api';                                // הפינות
import { drop } from '../../lib/memory';                                   // לרענן את הספרייה
import { nextToSort, sortCount, sortTo, toTrash } from '../../lib/sort';   // המיון
import type { Item } from '../../lib/types';

export default function Sort() { return <StaffOnly admin><Inner /></StaffOnly>; }

const clean = (n: string) => n.replace(/\.[^.]{1,5}$/, '').replace(/[_-]+/g, ' ').trim(); // שם התחלתי מהקובץ

function Inner() {
  const corners = useCached('corners', getCorners);
  const options = useMemo(() => { const all = corners.data ?? []; return all.filter((c) => !c.parent_id).flatMap((p) => [p, ...all.filter((c) => c.parent_id === p.id)]); }, [corners.data]);
  const [item, setItem] = useState<Item | null | undefined>(undefined);  // הסרטון שמוצג (null = אין עוד)
  const [left, setLeft] = useState(0);                                     // כמה נשארו
  const [skip, setSkip] = useState<string[]>([]);                          // דילגו עליהם עכשיו (יחזרו בפעם הבאה)
  const [title, setTitle] = useState('');                                  // השם
  const [corner, setCorner] = useState('');                                // הפינה
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load(sk = skip) {                                         // הבא בתור
    setErr(null);
    try { const [it, n] = await Promise.all([nextToSort(sk), sortCount()]); setItem(it); setLeft(n); setTitle(it ? clean(it.title) : ''); }
    catch (e) { setErr((e as Error).message); setItem(null); }
  }
  useEffect(() => { load([]); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(job: () => Promise<unknown>, text: string) {          // פעולה → הודעה → הבא
    setBusy(true); setMsg(null);
    try { await job(); drop('lib:'); drop('today'); setMsg({ ok: true, text }); await load(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  }
  const name = options.find((c) => c.id === corner)?.title ?? '';

  return (
    <>
      <TopBar title="📥 למיון" />
      <main className="page">
        {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
        {err && <p className="err" role="alert">{err}</p>}
        {item === undefined ? <p className="note">טוען…</p>
          : item === null ? <p className="note">אין סרטונים שמחכים למיון 💛{skip.length ? ' (חוץ ממה שדילגת עליו עכשיו)' : ''}</p>
          : <>
            <p className="note small">נשארו {left} סרטונים למיון</p>
            <MediaView item={item} />
            <label className="field">שם הסרטון<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
            <label className="field">לאיזו פינה?
              <select value={corner} onChange={(e) => setCorner(e.target.value)}>
                <option value="">בוחרים פינה…</option>
                {options.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.icon ?? ''} {c.title}</option>)}
              </select></label>
            <div className="two">
              <button className="btn" disabled={busy || !corner} onClick={() => act(() => sortTo(item, corner, title, true), `עלה לקהילה ✓ בפינה ${name}`)}>⬆️ לפרסם עכשיו</button>
              <button className="btn ghost" disabled={busy || !corner} onClick={() => act(() => sortTo(item, corner, title, false), `נשמר ✓ בספרייה, בפינה ${name}`)}>📚 לשמור בפינה</button>
            </div>
            <div className="two" style={{ marginTop: 10 }}>
              <button className="btn ghost" disabled={busy} onClick={() => act(() => toTrash(item), 'הועבר לזבל ✓ (אפשר להחזיר מהספרייה, בלשונית "הוסר")')}>🗑️ לזבל</button>
              <button className="btn ghost" disabled={busy} onClick={() => { const s = [...skip, item.id]; setSkip(s); setMsg(null); load(s); }}>⏭️ לדלג בינתיים</button>
            </div>
          </>}
        <p className="note small" style={{ marginTop: 18 }}><Link to="/admin/sort-upload">📤 להעלות עוד סרטונים למיון</Link></p>
      </main>
    </>
  );
}
