// "מחמאה חדשה" (נחמי, 17.12): צילומי מסך של הודעות וואטסאפ → מסגרת יפה בצבעי הקהילה → לפינת "מחמאות מהקהילה" ולסטטוס.
// ברירת המחדל: ה-AI מעתיק את טקסט ההודעה לבועה מעוצבת, בלי שמות ובלי טלפונים. אפשר גם את הצילום עצמו במסגרת.
import { useEffect, useMemo, useState } from 'react';
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { useAuth } from '../../lib/auth';
import { useCached } from '../../lib/cache';
import { getCorners } from '../../lib/api';
import { aiCompliments } from '../../lib/ai';
import { complimentCards, screenshotCard, type Note } from '../../lib/cards';
import { download, saveCards } from '../../lib/cards-save';

export default function ComplimentNew() { return <StaffOnly><Inner /></StaffOnly>; }

const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }); // 17.12

function Inner() {
  const { role } = useAuth();
  const corners = useCached('corners', getCorners);
  const [corner, setCorner] = useState('');
  useEffect(() => { if (!corner) { const c = (corners.data ?? []).find((x) => x.title.includes('מחמא')); if (c) setCorner(c.id); } }, [corners.data, corner]); // ברירת מחדל: פינת המחמאות
  const [shots, setShots] = useState<File[]>([]);                          // צילומי המסך
  const [mode, setMode] = useState<'text' | 'shot'>('text');               // טקסט בבועה / הצילום עצמו
  const [notes, setNotes] = useState<Note[]>([]);                          // ההודעות (אפשר לתקן)
  const [title, setTitle] = useState('מילים חמות מהקהילה');
  const [cards, setCards] = useState<HTMLCanvasElement[]>([]);
  const [busy, setBusy] = useState<string | null>(null), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const urls = useMemo(() => shots.map((f) => URL.createObjectURL(f)), [shots]);

  async function read() {                                                  // ✨ ה-AI מוציא את ההודעות
    if (!shots.length) { setMsg({ ok: false, t: 'בוחרים קודם צילומי מסך' }); return; }
    setBusy('ה-AI קורא את ההודעות…'); setMsg(null);
    try { const m = await aiCompliments(shots); if (!m.length) throw new Error('לא נמצאו הודעות בצילום. מנסים צילום ברור יותר'); setNotes(m.map((text) => ({ text }))); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }

  useEffect(() => {                                                        // תצוגה מקדימה
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const c = mode === 'shot' ? await Promise.all(urls.map((u) => screenshotCard(u, title))) : notes.some((n) => n.text.trim()) ? await complimentCards(notes, title) : [];
        if (alive) setCards(c);
      } catch (e) { if (alive) setMsg({ ok: false, t: (e as Error).message }); }
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [mode, urls, notes, title]);

  async function save(publish: boolean) {
    if (!cards.length || !corner) { setMsg({ ok: false, t: 'צריך הודעה ופינה' }); return; }
    setBusy('שומר…'); setMsg(null);
    try {
      const t = await saveCards(cards, { title: `${title} · ${today()}`, corner, body: mode === 'text' ? notes.map((n) => n.text + (n.sign ? ` (${n.sign})` : '')).join('\n\n') : '', publish, admin: role === 'admin' });
      setMsg({ ok: true, t }); setShots([]); setNotes([]);
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }
  const edit = (i: number, p: Partial<Note>) => setNotes((ns) => ns.map((n, j) => (j === i ? { ...n, ...p } : n)));

  return (
    <>
      <TopBar title="💌 מחמאה חדשה" />
      <main className="page">
        <p className="note">מעלים צילומי מסך של הודעות שקיבלת. ה-AI מעתיק את המילים לבועה יפה, בלי שמות ובלי מספרי טלפון. אפשר לתקן לפני שמפרסמים.</p>
        <label className="btn wide">{shots.length ? `📱 ${shots.length} צילומים ✓ (להחליף)` : '📱 לבחור צילומי מסך'}
          <input className="sr-only" type="file" accept="image/*" multiple onChange={(e) => { setShots([...(e.target.files ?? [])].slice(0, 6)); setNotes([]); }} /></label>
        <fieldset className="field" style={{ border: 0, padding: 0, marginTop: 12 }}>
          <legend>איך להציג?</legend>
          <label><input type="radio" checked={mode === 'text'} onChange={() => setMode('text')} /> המילים בבועה מעוצבת (בלי שמות) – מומלץ</label>
          <label><input type="radio" checked={mode === 'shot'} onChange={() => setMode('shot')} /> הצילום עצמו במסגרת (לחתוך קודם שמות ומספרים!)</label>
        </fieldset>
        {mode === 'text' && <button className="btn wide" disabled={!!busy || !shots.length} onClick={read}>✨ להוציא את ההודעות</button>}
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
          <div className="card-prev">{cards.map((c, i) => <img key={i} src={c.toDataURL('image/jpeg', 0.7)} alt={`התצוגה המקדימה ${i + 1}`} />)}</div>
          <label className="field">לאיזו פינה?
            <select value={corner} onChange={(e) => setCorner(e.target.value)}>
              <option value="">בוחרים פינה…</option>
              {(corners.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.icon ?? ''} {c.title}</option>)}
            </select></label>
          <div className="two">
            <button className="btn" disabled={!!busy || !corner} onClick={() => save(true)}>{role === 'admin' ? '⬆️ לפרסם בקהילה' : '📨 לשלוח לנחמי'}</button>
            {role === 'admin' && <button className="btn ghost" disabled={!!busy || !corner} onClick={() => save(false)}>📚 לשמור בספרייה</button>}
          </div>
          <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={() => cards.forEach((c, i) => download(c, `מחמאות-${i + 1}.jpg`))}>⬇️ להוריד לטלפון (לסטטוס)</button>
        </>}
      </main>
    </>
  );
}
