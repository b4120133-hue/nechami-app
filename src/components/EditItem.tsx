// חלון העריכה של פריט: שם, פינה, קישור ותאריך סיום. להעלות, לתזמן ולהסיר – ב"אפשרויות" (ItemActions).
import { useMemo, useRef, useState } from 'react';                        // כלים של React
import { useCached } from '../lib/cache';
import { getCorners } from '../lib/api';
import { publishItem, resubmit, titleTaken, updateItem } from '../lib/admin'; // הפעולות
import { couponTitle } from '../lib/coupon';                             // השם של קופון נבנה לבד
import { cleanUrl } from '../lib/url';                                   // קישור תקין בלבד
import { useModal } from '../lib/useModal';                              // חלון נגיש: פוקוס, Esc, הקפאת הרקע
import type { Item } from '../lib/types';

export default function EditItem({ item, admin, note, onClose, onSaved }: { item: Item; admin: boolean; note?: string; onClose: () => void; onSaved: (patch: Partial<Item>) => void }) { // חלון עריכה (נחמי – הכול; עורך – שם/פינה ושליחה שוב)
  const corners = useCached('corners', getCorners);
  const options = useMemo(() => {
    const all = corners.data ?? [];
    return all.filter((c) => !c.parent_id).flatMap((p) => [p, ...all.filter((c) => c.parent_id === p.id)]);
  }, [corners.data]);
  const [title, setTitle] = useState(item.title);
  const [corner, setCorner] = useState(item.corner_id ?? '');
  const [link, setLink] = useState(item.url ?? '');                        // קישור (הופך לכפתור)
  const [code, setCode] = useState(item.coupon_code ?? '');                // קוד קופון
  const [store, setStore] = useState(item.coupon_store ?? (item.coupon_code ? item.title : '')); // שם החנות
  const [deal, setDeal] = useState(item.coupon_deal ?? '');                // מה ההנחה
  const isCoupon = !!item.coupon_code || /קופונ/.test(corners.data?.find((c) => c.id === corner)?.title ?? '');
  const [until, setUntil] = useState(item.expires_at ? item.expires_at.slice(0, 10) : '');
  const [body, setBody] = useState(item.body ?? '');                       // פרטים / תנאים
  const [err, setErr] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);                                 // עובד (העברה בדרייב לוקחת שנייה-שתיים)
  const box = useRef<HTMLDivElement>(null);                                // החלון
  useModal(true, box, onClose);                                            // פוקוס נכנס, Esc סוגר, חוזרים לשורה שנלחצה
  async function save(status?: 'pending_review') {                         // שמירה (ועורך: גם שליחה שוב לאישור)
    const asCoupon = isCoupon && !!code.trim();                            // יש קוד → השם נבנה מהחנות וההנחה
    if (asCoupon ? !store.trim() : !title.trim()) { setErr(asCoupon ? 'צריך שם חנות' : 'צריך שם'); return; }
    let url: string | null; try { url = cleanUrl(link); } catch (e) { setErr((e as Error).message); return; } // קישור שבור – לא נשמר
    const patch = { ...(url !== (item.url ?? null) ? { url } : {}), ...(code.trim() !== (item.coupon_code ?? '') ? { coupon_code: code.trim() || null } : {}), title: asCoupon ? couponTitle(store, deal) : title.trim(), ...(asCoupon ? { coupon_store: store.trim(), coupon_deal: deal.trim() || null } : {}), corner_id: corner || null,
      ...(body.trim() !== (item.body ?? '') ? { body: body.trim() || null } : {}),   // פרטים שהשתנו
      ...(admin ? { expires_at: until ? new Date(until + 'T23:59:00').toISOString() : null } : {}) }; // תאריך סיום – רק נחמי
    setBusy(true); setErr(null);
    try {
      if (status === 'pending_review') {                                   // עורך: "תיקנתי – שליחה שוב"
        if (await titleTaken(patch.title, patch.corner_id, item.id)) throw new Error('כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם');
        await resubmit(item, patch);
      }
      else if (item.status === 'published' && patch.corner_id !== item.corner_id) await publishItem(item, patch); // פינה אחרת → גם הקובץ עובר לתיקייה שלה
      else await updateItem(item.id, patch);                               // סתם שמירה
      onSaved({ ...patch, ...(status ? { status } : {}) });
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="edit-title" ref={box} tabIndex={-1}> {/* חלון עריכה נגיש */}
        <div className="sheet-head"><b id="edit-title">עריכה: {item.title}</b><button className="icon-btn" onClick={onClose} aria-label="סגירה">✕</button></div>
        {!(isCoupon && code.trim()) && <label className="field">שם<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>}
        <label className="field">פינה<select value={corner} onChange={(e) => setCorner(e.target.value)}>
          <option value="">בלי פינה</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.title}</option>)}</select></label>
        <label className="field">קישור (לא חובה)<input type="url" inputMode="url" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" maxLength={1000} /></label>
        {isCoupon && <label className="field">שם החנות<input value={store} onChange={(e) => setStore(e.target.value)} maxLength={60} /></label>}
        {isCoupon && <label className="field">מה ההנחה<input value={deal} onChange={(e) => setDeal(e.target.value)} maxLength={60} /></label>}
        {isCoupon && <label className="field">קוד הקופון<input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} autoCapitalize="off" /></label>}
        <label className="field">{isCoupon ? 'פרטים ותנאים (לא חובה)' : 'טקסט (לא חובה)'}<textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} /></label>
        {note && <p className="note small fixnote">הערת נחמי: {note}</p>}  {/* מה ביקשה לתקן */}
        {admin && <label className="field">{isCoupon ? 'בתוקף עד' : 'עד מתי להציג (לפרסום בתשלום)'}<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>}
        {err && <p className="err" role="alert">{err}</p>}              {/* שגיאה מוכרזת */}
        <button className="btn wide" disabled={busy} onClick={() => save()}>{busy ? "רגע…" : "שמירה"}</button>
        {!admin && <button className="btn wide" style={{ marginTop: 10 }} disabled={busy} onClick={() => save('pending_review')}>✓ תיקנתי – לשלוח שוב לאישור</button>}
        {!admin && <p className="note small">כדי להחליף את הסרטון עצמו – מעלים קובץ חדש ב"להעלות" (בשם קצת אחר), ואת זה אפשר להשאיר.</p>}
      </div>
    </div>
  );
}
