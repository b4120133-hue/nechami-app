// הכפתורים של ההנהלה מתחת לכל סרטון בפינה: לשמור בטלפון, לערוך, להסיר – או להעלות (מה שעוד לא בקהילה).
import { lazy, Suspense, useState } from 'react';                // כלים של React
import { fullItem, publishItem, unpublishItem } from '../lib/admin'; // הפעולות במסד
import { SaveToPhone } from './SaveToPhone';                     // שמירה בטלפון
import { dropItem } from '../lib/cache';                         // להעלים מהרשימות שבטלפון
import { drop } from '../lib/memory';                            // לרענן את הספרייה ואת "היום שלי"
import type { Item } from '../lib/types';

const EditItem = lazy(() => import('./EditItem'));               // חלון העריכה – רק כשלוחצים

export default function CardTools({ item, onChange }: { item: Item; onChange?: (p: Partial<Item>) => void }) {
  const [status, setStatus] = useState(item.status);              // בקהילה / לא בקהילה (משתנה מיד)
  const [ask, setAsk] = useState(false);                         // "להסיר?" – שאלה אחת
  const [busy, setBusy] = useState(false);                       // עובד עכשיו
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); // מה יצא
  const [edit, setEdit] = useState<Item | null>(null);            // הפריט המלא, לעריכה
  const live = status === 'published';                           // הקהל רואה את זה?

  function changed(p: Partial<Item>) {                            // השתנה משהו → לרענן בכל המסכים
    if (p.status) { setStatus(p.status); if (p.status !== 'published') dropItem(item.id); }
    drop('lib:'); drop('today'); drop('review'); onChange?.(p);
  }
  async function act(up: boolean) {                               // להעלות / להסיר
    setBusy(true); setMsg(null); setAsk(false);
    try {
      const full = await fullItem(item.id); if (!full) throw new Error('הפריט לא נמצא'); // המצב העדכני מהמסד
      const warn = up ? (await publishItem(full), null) : await unpublishItem(full);
      changed({ status: up ? 'published' : 'archived' });
      setMsg(warn ? { ok: false, text: warn } : { ok: true, text: up ? 'עלה לקהילה ✓' : 'הוסר ✓ נשמר בספרייה' });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  }
  async function openEdit() {                                     // לערוך
    setBusy(true); setMsg(null);
    try { setEdit(await fullItem(item.id)); } catch { setMsg({ ok: false, text: 'לא נטען. לנסות שוב' }); }
    setBusy(false);
  }
  const t = item.title;                                           // לקורא מסך: על איזה סרטון הכפתור
  return (
    <div className="tools">
      {msg && <p className={msg.ok ? 'tools-ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {ask ? <>
        <p className="tools-ok">להסיר מהקהילה?</p>
        <button onClick={() => act(false)}>כן, להסיר</button><button onClick={() => setAsk(false)}>לא</button>
      </> : <>
        {!live && <button className="up" disabled={busy} onClick={() => act(true)} aria-label={`להעלות לקהילה: ${t}`}>{busy ? 'רגע…' : '⬆️ להעלות'}</button>}
        <SaveToPhone item={item} small />
        <button disabled={busy} onClick={openEdit} aria-label={`לערוך: ${t}`}>✏️ לערוך</button>
        {live && <button disabled={busy} onClick={() => setAsk(true)} aria-label={`להסיר מהקהילה: ${t}`}>{busy ? 'רגע…' : '✖️ להסיר'}</button>}
      </>}
      {edit && <Suspense fallback={null}><EditItem item={edit} admin onClose={() => setEdit(null)} onSaved={(p) => { changed(p); setEdit(null); setMsg({ ok: true, text: 'נשמר ✓' }); }} /></Suspense>}
    </div>
  );
}
