// מתחת לכל סרטון בפינה, להנהלה: כפתור "אפשרויות" אחד. מה שעוד לא בקהילה מקבל גם "להעלות" בלחיצה אחת.
import { useState } from 'react';                                // כלים של React
import { fullItem, publishItem } from '../lib/admin';            // הפעולות במסד
import ItemOptions from './ItemActions';                         // חלון האפשרויות
import { drop } from '../lib/memory';                            // לרענן את הספרייה ואת "היום שלי"
import type { Item } from '../lib/types';

export default function CardTools({ item }: { item: Item }) {
  const [status, setStatus] = useState(item.status);              // בקהילה / לא בקהילה (משתנה מיד)
  const [title, setTitle] = useState(item.title);                // השם (אם שונה עכשיו)
  const [busy, setBusy] = useState(false);                       // עובד עכשיו
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); // מה יצא
  const [open, setOpen] = useState<Item | null>(null);            // הפריט המלא, כשהחלון פתוח
  const live = status === 'published';                           // הקהל רואה את זה?

  async function load(then: (full: Item) => Promise<void> | void) { // קודם המצב העדכני מהמסד, ואז הפעולה
    setBusy(true); setMsg(null);
    try { const full = await fullItem(item.id); if (!full) throw new Error('הפריט לא נמצא'); await then(full); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'לא נטען. לנסות שוב' }); }
    setBusy(false);
  }
  const up = () => load(async (full) => {                        // להעלות בלחיצה אחת
    await publishItem(full); setStatus('published'); drop('lib:'); drop('today'); drop('review'); setMsg({ ok: true, text: 'עלה לקהילה ✓' });
  });
  function changed(p: Partial<Item>) {                            // משהו השתנה בחלון
    if (p.status) { setStatus(p.status); setMsg(p.status === 'published' ? { ok: true, text: 'עלה לקהילה ✓' } : p.status === 'archived' ? { ok: true, text: 'הוסר ✓' } : null); }
    if (p.title) setTitle(p.title);
  }
  return (<>
    <div className="tools">
      {msg && <p className={msg.ok ? 'tools-ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {!live && <button className="up" disabled={busy} onClick={up} aria-label={`להעלות לקהילה: ${title}`}>{busy ? 'רגע…' : '⬆️ להעלות'}</button>}
      <button disabled={busy} onClick={() => load(setOpen)} aria-haspopup="dialog" aria-label={`אפשרויות: ${title}`}>⋯ אפשרויות</button>
    </div>
    {open && <ItemOptions item={open} onClose={() => setOpen(null)} onChange={changed} />}
  </>);
}
