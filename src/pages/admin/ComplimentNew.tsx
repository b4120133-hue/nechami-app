// "מחמאה חדשה" (נחמי, 17.12): צילומי מסך של הודעות וואטסאפ → מסגרת יפה בצבעי הקהילה → לפינת "מחמאות מהקהילה" ולסטטוס.
// ברירת המחדל: הצילום עצמו במסגרת, וה-AI חותך אותו להודעה (בלי השם והטלפון למעלה). אפשר גם רק את המילים בבועה מעוצבת.
import { useEffect, useMemo, useState } from 'react';
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { useAuth } from '../../lib/auth';
import { useCached } from '../../lib/cache';
import { getCorners } from '../../lib/api';
import { aiCompliments, type Box } from '../../lib/ai';
import { complimentCards, screenshotCard, type Note } from '../../lib/cards';
import { download, saveCards } from '../../lib/cards-save';
import { CardPreview } from '../../components/CardPreview';            // לחיצה → בגודל מלא

export default function ComplimentNew() { return <StaffOnly><Inner /></StaffOnly>; }
export const ComplimentForm = ({ corners }: { corners: string[] }) => <Inner fixed={corners} />; // בתוך "להעלות"

const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }); // 17.12

function Inner({ fixed }: { fixed?: string[] }) {                       // fixed = הפינות שנבחרו ב"להעלות"
  const { role } = useAuth();
  const corners = useCached('corners', getCorners);
  const [corner, setCorner] = useState('');
  useEffect(() => { if (!corner) { const c = (corners.data ?? []).find((x) => x.title.includes('מחמא')); if (c) setCorner(c.id); } }, [corners.data, corner]); // ברירת מחדל: פינת המחמאות
  const [shots, setShots] = useState<File[]>([]);                          // צילומי המסך
  const [mode, setMode] = useState<'text' | 'shot'>('shot');               // הצילום עצמו (חתוך) / רק המילים בבועה
  const [crops, setCrops] = useState<(Box | null)[]>([]);                  // החיתוך שה-AI מצא לכל צילום
  const [noCut, setNoCut] = useState(false);                               // בלי חיתוך (הצילום המלא)
  const [notes, setNotes] = useState<Note[]>([]);                          // ההודעות (אפשר לתקן)
  const [title, setTitle] = useState('מילים חמות מהקהילה');
  const [cards, setCards] = useState<HTMLCanvasElement[]>([]);
  const [busy, setBusy] = useState<string | null>(null), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const urls = useMemo(() => shots.map((f) => URL.createObjectURL(f)), [shots]);

  async function read() {                                                  // ✨ ה-AI מוציא את ההודעות
    if (!shots.length) { setMsg({ ok: false, t: 'בוחרים קודם צילומי מסך' }); return; }
    setBusy('ה-AI קורא וחותך…'); setMsg(null);
    try {
      const r = await aiCompliments(shots); setCrops(r.crops);
      if (!r.messages.length && !r.crops.some(Boolean)) throw new Error('לא נמצאו הודעות בצילום. מנסים צילום ברור יותר');
      setNotes(r.messages.map((text) => ({ text })));
    }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }

  useEffect(() => {                                                        // תצוגה מקדימה
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const c = mode === 'shot' ? await Promise.all(urls.map((u, i) => screenshotCard(u, title, noCut ? null : crops[i] ?? null))) : notes.some((n) => n.text.trim()) ? await complimentCards(notes, title) : [];
        if (alive) setCards(c);
      } catch (e) { if (alive) setMsg({ ok: false, t: (e as Error).message }); }
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [mode, urls, notes, title, crops, noCut]);

  async function save(publish: boolean) {
    const targets = fixed ?? (corner ? [corner] : []);                      // לאן שומרים
    if (!cards.length || !targets.length) { setMsg({ ok: false, t: 'צריך הודעה ופינה' }); return; }
    setBusy('שומר…'); setMsg(null);
    try {
      let t = ''; for (const c of targets) t = await saveCards(cards, { title: `${title} · ${today()}`, corner: c, body: mode === 'text' ? notes.map((n) => n.text + (n.sign ? ` (${n.sign})` : '')).join('\n\n') : '', publish, admin: role === 'admin' });
      setMsg({ ok: true, t }); setShots([]); setNotes([]);
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }
  const edit = (i: number, p: Partial<Note>) => setNotes((ns) => ns.map((n, j) => (j === i ? { ...n, ...p } : n)));

  return (
    <>
      {!fixed && <TopBar title="💌 מחמאה חדשה" />}
      <main className={fixed ? undefined : 'page'}>
        <p className="note">מעלים צילום מסך של הודעה שקיבלת. ה-AI חותך אותה (בלי השם והטלפון שלמעלה) ושם אותה במסגרת יפה. בודקים בתצוגה, ואז מפרסמים.</p>
        <label className="btn wide">{shots.length ? `📱 ${shots.length} צילומים ✓ (להחליף)` : '📱 לבחור צילומי מסך'}
          <input className="sr-only" type="file" accept="image/*" multiple onChange={(e) => { setShots([...(e.target.files ?? [])].slice(0, 6)); setNotes([]); setCrops([]); }} /></label>
        <fieldset className="field" style={{ border: 0, padding: 0, marginTop: 12 }}>
          <legend>איך להציג?</legend>
          <label><input type="radio" checked={mode === 'shot'} onChange={() => setMode('shot')} /> ההודעה כמו בוואטסאפ, במסגרת יפה (ה-AI חותך את השם והטלפון שלמעלה)</label>
          <label><input type="radio" checked={mode === 'text'} onChange={() => setMode('text')} /> רק המילים, בבועה מעוצבת</label>
        </fieldset>
        <button className="btn wide" disabled={!!busy || !shots.length} onClick={read}>{mode === 'shot' ? '✨ לחתוך לבד את ההודעה' : '✨ להוציא את ההודעות'}</button>
        {mode === 'shot' && crops.some(Boolean) && <label className="note small"><input type="checkbox" checked={noCut} onChange={(e) => setNoCut(e.target.checked)} /> בלי חיתוך (כל הצילום)</label>}
        {busy && <p className="note" role="status">{busy}</p>}
        {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}

        {mode === 'text' && notes.map((n, i) => (
          <div key={i} className="note-edit">
            <label className="field">הודעה {i + 1}<textarea value={n.text} onChange={(e) => edit(i, { text: e.target.value })} /></label>
            <label className="field">חתימה (לא חובה, בלי שם מלא)<input value={n.sign ?? ''} onChange={(e) => edit(i, { sign: e.target.value })} placeholder="למשל: אמא לשישה מירושלים" maxLength={40} /></label>
            <button className="btn ghost" onClick={() => setNotes((ns) => ns.filter((_, j) => j !== i))}>🗑️ להוריד את ההודעה הזו</button>
          </div>
        ))}

        {!!cards.length && <>
          <label className="field" style={{ marginTop: 16 }}>הכותרת בכרטיס<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={26} /></label>
          <CardPreview cards={cards} />
          {!fixed && <label className="field">לאיזו פינה?
            <select value={corner} onChange={(e) => setCorner(e.target.value)}>
              <option value="">בוחרים פינה…</option>
              {(corners.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.icon ?? ''} {c.title}</option>)}
            </select></label>}
          <div className="two">
            <button className="btn" disabled={!!busy} onClick={() => save(true)}>{role === 'admin' ? '⬆️ לפרסם בקהילה' : '📨 לשלוח לנחמי'}</button>
            {role === 'admin' && <button className="btn ghost" disabled={!!busy} onClick={() => save(false)}>📚 לשמור בספרייה</button>}
          </div>
          <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={() => cards.forEach((c, i) => download(c, `מחמאות-${i + 1}.jpg`))}>⬇️ להוריד לטלפון (לסטטוס)</button>
        </>}
      </main>
    </>
  );
}
