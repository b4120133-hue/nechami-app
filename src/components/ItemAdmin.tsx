// הכפתורים של נחמי על הפריט עצמו: לערוך, ולהוריד מהקהילה (עם "להחזיר" אם התחרטה).
import { useEffect, useState } from 'react';                      // כלים של React
import EditItem from './EditItem';                               // חלון העריכה (אותו חלון כמו בספרייה)
import { fullItem, publishItem, unpublishItem } from '../lib/admin'; // הפעולות
import { ShareStatus } from './ShareStatus';                     // לסטטוס
import { SaveToPhone } from './SaveToPhone';                     // שמירה בטלפון – רק להנהלה
import { prepareDrive } from '../lib/drive';                     // Google מוכן מראש (רק לפריט ישן)
import { dropItem } from '../lib/cache';                         // להעלים מהרשימות
import { drop } from '../lib/memory';
import type { Item } from '../lib/types';

export default function ItemAdmin({ id, onChange }: { id: string; onChange: (patch: Partial<Item>) => void }) {
  const [item, setItem] = useState<Item | null>(null);            // הפריט המלא (כולל מה שהקהל לא מקבל)
  const [edit, setEdit] = useState(false);                       // חלון העריכה פתוח
  const [sure, setSure] = useState(false);                       // "להוריד?" – לחיצה שנייה
  const [busy, setBusy] = useState(false);                       // עובד עכשיו
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); // מה יצא
  useEffect(() => {                                              // מביא את הפריט המלא
    let alive = true;
    prepareDrive();
    fullItem(id).then((i) => alive && setItem(i), () => {});      // לא נטען → פשוט אין כפתורים
    return () => { alive = false; };
  }, [id]);
  if (!item) return null;                                        // עוד לא נטען

  const set = (p: Partial<Item>) => {                            // השתנה → כאן, במסך וברשימות
    setItem({ ...item, ...p }); onChange(p); drop('lib:'); drop('today');
    if (p.status && p.status !== 'published') dropItem(id);
  };
  async function act(down: boolean) {                            // להוריד / להחזיר
    setBusy(true); setMsg(null); setSure(false);
    try {
      const warn = down ? await unpublishItem(item!) : (await publishItem(item!), null);
      set({ status: down ? 'archived' : 'published' });
      setMsg(warn ? { ok: false, text: warn } : { ok: true, text: down ? 'ירד מהקהילה ✓ הוא נשמר בספרייה' : 'חזר לקהילה ✓' });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  }
  return (
    <section aria-label="ניהול הפריט" style={{ marginTop: 14 }}>
      {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      <ShareStatus item={item} />
      <SaveToPhone item={item} />
      <div style={{ height: 12 }} />
      {sure ? <>
        <p className="note small">להוריד מהקהילה? הקהל יפסיק לראות את זה מיד.</p>
        <div className="two"><button className="btn" onClick={() => act(true)}>כן, להוריד</button><button className="btn ghost" onClick={() => setSure(false)}>לא</button></div>
      </> : (
        <div className="two">
          <button className="btn ghost" disabled={busy} onClick={() => setEdit(true)}>✏️ לערוך</button>
          {item.status === 'published' ? <button className="btn ghost" disabled={busy} onClick={() => setSure(true)}>{busy ? 'רגע…' : 'להוריד מהקהילה'}</button>
            : <button className="btn ghost" disabled={busy} onClick={() => act(false)}>{busy ? 'רגע…' : 'להחזיר לקהילה'}</button>}
        </div>)}
      {edit && <EditItem item={item} admin onClose={() => setEdit(false)} onSaved={(p) => { set(p); setEdit(false); setMsg({ ok: true, text: 'נשמר ✓' }); }} />}
    </section>
  );
}
