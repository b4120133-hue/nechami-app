// "אפשרויות" של סרטון, במקום אחד: להעלות, לתזמן, לשמור בטלפון, לשתף, לערוך, להסיר.
// אותה רשימה בדיוק בכל מקום: מתחת לסרטון בפינה, במסך הסרטון ובספרייה. רק להנהלה.
import { lazy, Suspense, useRef, useState } from 'react';          // כלים של React
import { publishItem, unpublishItem, updateItem } from '../lib/admin'; // הפעולות במסד
import { SaveToPhone } from './SaveToPhone';                     // שמירה בטלפון
import { ShareStatus } from './ShareStatus';                     // שיתוף לסטטוס
import { Coupon } from './Coupon';
import { MediaView } from './MediaView';                         // לצפות בקובץ עצמו                               // קופון: הקוד, לחנות, לשתף – כמו שהקהל רואה
import { dropItem } from '../lib/cache';                         // להעלים מהרשימות שבטלפון
import { drop } from '../lib/memory';                            // לרענן את הספרייה ואת "היום שלי"
import { ilLocal, ilToIso, when } from '../lib/schedule';        // שעון ישראל
import { useModal } from '../lib/useModal';                      // חלון נגיש
import type { Item } from '../lib/types';

const EditItem = lazy(() => import('./EditItem'));               // חלון העריכה – רק כשלוחצים
type Msg = { ok: boolean; text: string } | null;                 // מה יצא מהפעולה
type Change = (p: Partial<Item>) => void;                        // מה השתנה בפריט

function refresh(id: string, p: Partial<Item>) {                  // השתנה → הרשימות נטענות מחדש, ומה שהוסר נעלם
  drop('lib:'); drop('today'); drop('review');
  if (p.status && p.status !== 'published') dropItem(id);
}

export function ItemActions({ item, onChange, onEdit, start = null }: { item: Item; onChange: Change; onEdit: () => void; start?: Msg }) {
  const [ask, setAsk] = useState(false);                         // "להסיר?" – שאלה אחת
  const [plan, setPlan] = useState(false);                       // שדה התזמון פתוח
  const [at, setAt] = useState(item.publish_at ? ilLocal(item.publish_at) : ''); // מתי יעלה לבד
  const [busy, setBusy] = useState(false);                       // עובד עכשיו
  const [see, setSee] = useState(false);                         // הקובץ פתוח לצפייה
  const [askDel, setAskDel] = useState(false);                   // "למחוק?" (טיוטה)
  const [msg, setMsg] = useState<Msg>(start);                    // מה יצא
  const live = item.status === 'published';                      // הקהל רואה את זה?
  const canPlan = !live && (!!item.storage_path || !item.drive_file_id); // קובץ ישן בדרייב לא עולה לבד

  async function run(job: () => Promise<{ p: Partial<Item>; text: string; warn?: string | null }>) { // כל פעולה: עובד → הודעה
    setBusy(true); setMsg(null); setAsk(false);
    try {
      const { p, text, warn } = await job();
      refresh(item.id, p); onChange(p); setPlan(false);
      setMsg(warn ? { ok: false, text: warn } : { ok: true, text });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  }
  const up = () => run(async () => { await publishItem(item); return { p: { status: 'published', publish_at: null }, text: 'עלה לקהילה ✓ כולם רואים' }; });
  const pin = () => run(async () => {                             // לנעוץ בראש הפינה (דף כללים / תבנית) – או לבטל
    const p = { pinned: !item.pinned }; await updateItem(item.id, p);                   // הפינה נטענת מחדש בכניסה הבאה
    return { p, text: p.pinned ? (live ? 'נעוץ ✓ מופיע ראשון בפינה' : 'נעוץ ✓ יופיע ראשון בפינה כשיעלה לקהילה') : 'הנעיצה בוטלה ✓' };
  });
  const offNew = () => run(async () => {                          // להוריד מ"חדש" (או להחזיר) – הפריט נשאר בפינה שלו
    const p = { off_new: !item.off_new }; await updateItem(item.id, p);
    return { p, text: p.off_new ? 'הורד מ"חדש" ✓ נשאר בפינה שלו' : 'חזר ל"חדש" ✓' };
  });
  const trash = () => run(async () => { await updateItem(item.id, { status: 'archived' }); return { p: { status: 'archived' }, text: 'הועבר לזבל ✓ (אפשר להחזיר מהספרייה, בלשונית "הוסר")' }; }); // טיוטה → זבל
  const down = () => run(async () => ({ warn: await unpublishItem(item), p: { status: 'archived' }, text: 'הוסר מהקהילה ✓ נשמר בספרייה' }));
  const schedule = (to: string) => run(async () => {              // לתזמן (ריק = לבטל)
    if (to && !item.corner_id) throw new Error('כדי לתזמן צריך לבחור פינה. לוחצים "לערוך"');
    if (to && Date.parse(ilToIso(to)) <= Date.now()) throw new Error('השעה הזו כבר עברה. בוחרים זמן עתידי');
    const p: Partial<Item> = { status: 'draft', publish_at: to ? ilToIso(to) : null, publish_quiet: !!to && !!item.publish_quiet };
    await updateItem(item.id, p); if (!to) setAt('');
    return { p, text: to ? `תוזמן ✓ יעלה לבד ב${when(p.publish_at!)}` : 'התזמון בוטל ✓' };
  });

  return (
    <div className="acts">
      {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {(item.storage_path || item.drive_file_id) && (see ? <div className="see"><MediaView item={item} /><button className="btn ghost wide" onClick={() => setSee(false)}>לסגור את התצוגה</button></div>
        : <button className="btn ghost wide" onClick={() => setSee(true)}>👁️ לצפות</button>)}
      {item.coupon_code && <Coupon item={item} />}                {/* קופון: לשתף, לחנות, להעתיק – ישר מכאן */}
      {!live && <button className="btn wide" disabled={busy} onClick={up}>{busy ? 'רגע…' : '⬆️ להעלות לקהילה'}</button>}
      {canPlan && !plan && <button className="btn ghost wide" disabled={busy} onClick={() => setPlan(true)}>{item.publish_at ? `🗓️ יעלה לבד ב${when(item.publish_at)} · לשנות` : '🗓️ לתזמן ליום ושעה'}</button>}
      {canPlan && plan && <div className="plan">                  {/* בוחרים מתי, ושומרים */}
        <label className="field">באיזה יום ושעה שיעלה לבד?<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>
        <p className="note small">בשבת ובחג לא עולה כלום. זה עולה אחרי צאת השבת או החג.</p>
        <div className="two"><button className="btn" disabled={busy || !at} onClick={() => schedule(at)}>לשמור תזמון</button>
          {item.publish_at ? <button className="btn ghost" disabled={busy} onClick={() => schedule('')}>לבטל תזמון</button> : <button className="btn ghost" onClick={() => setPlan(false)}>לא עכשיו</button>}</div>
      </div>}
      {live && <button className="btn ghost wide" disabled={busy} onClick={offNew}>{item.off_new ? '✨ להחזיר ל"חדש"' : '🙈 להוריד מ"חדש" (נשאר בפינה)'}</button>}
      {item.corner_id && !item.coupon_code && <button className="btn ghost wide" disabled={busy} onClick={pin}>{item.pinned ? '📌 לבטל את הנעיצה' : '📌 לנעוץ בראש הפינה (כללים / תבנית)'}</button>}
      <SaveToPhone item={item} />
      <ShareStatus item={item} />
      <button className="btn ghost wide" disabled={busy} onClick={onEdit}>{item.coupon_code ? '✏️ לערוך את הקופון: הנחה, קוד, קישור, תוקף' : '✏️ לערוך: שם, פינה, קישור'}</button>
      {live && (ask ? <div>
        <p className="note small">להסיר מהקהילה? הקהל יפסיק לראות את זה מיד.</p>
        <div className="two"><button className="btn" onClick={down}>כן, להסיר</button><button className="btn ghost" onClick={() => setAsk(false)}>לא</button></div>
      </div> : <button className="btn ghost wide" disabled={busy} onClick={() => setAsk(true)}>{busy ? 'רגע…' : '✖️ להסיר מהקהילה'}</button>)}
      {!live && item.status !== 'archived' && (askDel ? <div>
        <p className="note small">להעביר לזבל? אפשר להחזיר אחר כך מהספרייה, בלשונית "הוסר".</p>
        <div className="two"><button className="btn" onClick={trash}>כן, לזבל</button><button className="btn ghost" onClick={() => setAskDel(false)}>לא</button></div>
      </div> : <button className="btn ghost wide" disabled={busy} onClick={() => setAskDel(true)}>🗑️ למחוק (לזבל)</button>)}
    </div>
  );
}

export default function ItemOptions({ item: first, note, onClose, onChange }: { item: Item; note?: string; onClose: () => void; onChange: Change }) { // אותה רשימה בחלון שעולה מלמטה
  const [item, setItem] = useState(first);                       // הפריט, כולל מה שהשתנה עכשיו
  const [edit, setEdit] = useState(false);                       // עברו לעריכה
  const [saved, setSaved] = useState<Msg>(null);                 // "נשמר" אחרי עריכה
  const change = (p: Partial<Item>) => { setItem((i) => ({ ...i, ...p })); onChange(p); };
  if (edit) return <Suspense fallback={null}><EditItem item={item} admin note={note} onClose={() => setEdit(false)}
    onSaved={(p) => { refresh(item.id, p); change(p); setSaved({ ok: true, text: 'נשמר ✓' }); setEdit(false); }} /></Suspense>;
  return <Sheet item={item} note={note} onClose={onClose}><ItemActions item={item} start={saved} onChange={change} onEdit={() => setEdit(true)} /></Sheet>;
}

function Sheet({ item, note, onClose, children }: { item: Item; note?: string; onClose: () => void; children: React.ReactNode }) { // החלון עצמו
  const box = useRef<HTMLDivElement>(null);
  useModal(true, box, onClose);                                  // פוקוס נכנס, Esc סוגר, והרקע קפוא
  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="opt-title" ref={box} tabIndex={-1}>
        <div className="sheet-head"><b id="opt-title">{item.title}</b><button className="icon-btn" onClick={onClose} aria-label="סגירה">✕</button></div>
        {note && <p className="note small fixnote">הערת נחמי: {note}</p>}
        {children}
      </div>
    </div>
  );
}
