// טופס של תבנית מאושרת בתוך "להעלות": ממלאים שדות, תמונה רק אם יש, ורואים את הכרטיס מוכן → לפינה (או לכמה פינות) ולסטטוס.
import { useEffect, useState } from 'react';                               // כלים של React
import { useAuth } from '../lib/auth';                                     // נחמי או עורך
import type { TplDef } from '../lib/tpl-data';
import { missing, shrinkPhoto, tplCard } from '../lib/tpl';               // הציור בתבנית
import { download, saveCards } from '../lib/cards-save';                  // שמירה והורדה
import { CardPreview } from './CardPreview';                              // לחיצה → בגודל מלא

const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }); // 22.12

export function TplForm({ tpl, corners }: { tpl: TplDef; corners: string[] }) {
  const { role } = useAuth();
  const [vals, setVals] = useState<Record<string, string>>({});           // מה שנכתב בכל שדה
  const [photo, setPhoto] = useState<string | null>(null);                // תמונה משלך (לא חובה)
  const [card, setCard] = useState<HTMLCanvasElement | null>(null);       // הכרטיס המוכן
  const [busy, setBusy] = useState<string | null>(null), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { setVals({}); setPhoto(null); setMsg(null); }, [tpl.id]); // תבנית אחרת → טופס נקי

  useEffect(() => {                                                        // תצוגה מקדימה – מתעדכנת אחרי כל שינוי
    let alive = true;
    const t = setTimeout(() => { tplCard(tpl, vals, photo).then((c) => alive && setCard(c)).catch((e) => alive && setMsg({ ok: false, t: (e as Error).message })); }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [tpl, vals, photo]);

  async function pickPhoto(f?: File) {                                     // תמונה משלך במקום תמונת התבנית
    if (!f) return;
    try { setPhoto(await shrinkPhoto(f)); } catch { setMsg({ ok: false, t: 'לא הצלחנו לקרוא את התמונה. מנסים JPG או PNG' }); }
  }

  async function save(publish: boolean) {
    const miss = missing(tpl, vals);                                       // שדות חובה ריקים
    if (miss.length) { setMsg({ ok: false, t: 'חסר: ' + miss.join(', ') }); return; }
    if (!card || !corners.length) { setMsg({ ok: false, t: 'בוחרים פינה למעלה' }); return; }
    const first = tpl.fields.map((f) => (vals[f.k] ?? '').trim()).find(Boolean) ?? ''; // השדה הראשון – לשם
    const title = `${tpl.name}${first && first !== tpl.name ? ' – ' + first.slice(0, 40) : ''} · ${today()}`; // שם בספרייה
    const body = tpl.fields.filter((f) => (vals[f.k] ?? '').trim()).map((f) => `${f.label}: ${vals[f.k].trim()}`).join('\n'); // הטקסט (לחיפוש)
    setBusy('שומר…'); setMsg(null);
    try {
      let t = '';
      for (const c of corners) t = await saveCards([card], { title, corner: c, body, publish, admin: role === 'admin' }); // לכל פינה שנבחרה
      setMsg({ ok: true, t: corners.length > 1 ? `${t} (${corners.length} פינות)` : t }); setVals({}); setPhoto(null);
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }
  const set = (k: string) => (e: { target: { value: string } }) => setVals((v) => ({ ...v, [k]: e.target.value })); // שינוי שדה

  return (
    <section aria-label={'תבנית ' + tpl.name}>
      <p className="note">ממלאים, ורואים למטה את הכרטיס מוכן. תמונה לא חובה: בלי תמונה נשארת התמונה של התבנית.</p>
      {tpl.fields.map((f) => (
        <label key={f.k} className="field">{f.label}{f.opt ? ' (לא חובה)' : ''}
          {f.long ? <textarea value={vals[f.k] ?? ''} onChange={set(f.k)} placeholder={f.hint} maxLength={160} />
            : <input value={vals[f.k] ?? ''} onChange={set(f.k)} placeholder={f.hint} maxLength={60} />}
        </label>
      ))}
      <label className="btn ghost wide">{photo ? '📷 להחליף את התמונה' : '📷 תמונה משלך (לא חובה)'}
        <input className="sr-only" type="file" accept="image/*" onChange={(e) => pickPhoto(e.target.files?.[0])} /></label>
      {photo && <button type="button" className="link" onClick={() => setPhoto(null)}>לחזור לתמונה של התבנית</button>}
      {card && <CardPreview cards={[card]} />}
      {busy && <p className="note" role="status">{busy}</p>}
      {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}
      <div className="two">
        <button className="btn" disabled={!!busy || !card} onClick={() => save(true)}>{role === 'admin' ? '⬆️ לפרסם בקהילה' : '📨 לשלוח לנחמי'}</button>
        {role === 'admin' && <button className="btn ghost" disabled={!!busy || !card} onClick={() => save(false)}>📚 לשמור בספרייה</button>}
      </div>
      {card && <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={() => download(card, `${tpl.name}.jpg`)}>⬇️ להוריד לטלפון (לסטטוס)</button>}
    </section>
  );
}
