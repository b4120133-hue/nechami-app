// חלון העריכה של פריט: שם, פינה, תאריך סיום, תזמון, פרסום והורדה. נפתח מהספרייה וגם מהפריט עצמו.
import { useMemo, useRef, useState } from 'react';                        // כלים של React
import { useCached } from '../lib/cache';
import { getCorners } from '../lib/api';
import { publishItem, resubmit, titleTaken, unpublishItem, updateItem } from '../lib/admin'; // הפעולות
import { ilLocal, ilToIso } from '../lib/schedule';                      // שעון ישראל
import { couponTitle } from '../lib/coupon';                             // השם של קופון נבנה לבד
import { cleanUrl } from '../lib/url';                                   // קישור תקין בלבד
import { SaveToPhone } from './SaveToPhone';                             // שמירה בטלפון
import { ShareStatus } from './ShareStatus';                             // שיתוף לסטטוס
import { useModal } from '../lib/useModal';                              // חלון נגיש: פוקוס, Esc, הקפאת הרקע
import type { Item, ItemStatus } from '../lib/types';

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
  const [at, setAt] = useState(item.publish_at ? ilLocal(item.publish_at) : ''); // מתי יעלה לבד
  const canPlan = admin && item.status !== 'published' && (!!item.storage_path || !item.drive_file_id); // קובץ ישן בדרייב – לא עולה לבד
  const [err, setErr] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);                                 // עובד (העברה בדרייב לוקחת שנייה-שתיים)
  const box = useRef<HTMLDivElement>(null);                                // החלון
  useModal(true, box, onClose);                                            // פוקוס נכנס, Esc סוגר, חוזרים לשורה שנלחצה
  async function save(status?: ItemStatus) {                               // שמירה (ואולי שינוי שלב)
    const asCoupon = isCoupon && !!code.trim();                            // יש קוד → השם נבנה מהחנות וההנחה
    if (asCoupon ? !store.trim() : !title.trim()) { setErr(asCoupon ? 'צריך שם חנות' : 'צריך שם'); return; }
    const moved = canPlan && at !== (item.publish_at ? ilLocal(item.publish_at) : ''); // התזמון השתנה?
    if (moved && at && !status) {                                          // קבעה מתי יעלה
      if (!corner) { setErr('כדי לתזמן צריך לבחור פינה'); return; }
      if (Date.parse(ilToIso(at)) <= Date.now()) { setErr('השעה הזו כבר עברה. בוחרים זמן עתידי, או לוחצים "לפרסם בקהילה"'); return; }
      status = 'draft';                                                    // מחכה בספרייה עד השעה
    }
    let url: string | null; try { url = cleanUrl(link); } catch (e) { setErr((e as Error).message); return; } // קישור שבור – לא נשמר
    const patch = { ...(url !== (item.url ?? null) ? { url } : {}), ...(code.trim() !== (item.coupon_code ?? '') ? { coupon_code: code.trim() || null } : {}), title: asCoupon ? couponTitle(store, deal) : title.trim(), ...(asCoupon ? { coupon_store: store.trim(), coupon_deal: deal.trim() || null } : {}), corner_id: corner || null,
      ...(admin ? { expires_at: until ? new Date(until + 'T23:59:00').toISOString() : null } : {}),
      ...(moved && (!status || status === 'draft') ? { publish_at: at ? ilToIso(at) : null, publish_quiet: !!at && !!item.publish_quiet } : {}) }; // תאריך סיום – רק נחמי
    setBusy(true); setErr(null);
    try {
      let warn: string | null = null;                                      // אזהרה (נשמר, אבל משהו בדרייב לא הסתדר)
      if (status === 'published') await publishItem(item, patch);          // פרסום: הקובץ עובר לתיקיית הקהילה בדרייב
      else if (status === 'archived') warn = await unpublishItem(item, patch, 'archived'); // הורדה: לתיקיית "הורד מהקהילה"
      else if (status === 'draft' && item.status === 'published') warn = await unpublishItem(item, patch, 'draft'); // מהקהילה חזרה לספרייה: גם הקובץ יוצא מהתיקייה הגלויה
      else if (status === 'pending_review') {                              // עורך: "תיקנתי – שליחה שוב"
        if (await titleTaken(patch.title, patch.corner_id, item.id)) throw new Error('כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם');
        await resubmit(item, patch);
      }
      else if (!status && item.status === 'published' && patch.corner_id !== item.corner_id) await publishItem(item, patch); // פינה אחרת → גם הקובץ עובר לתיקייה שלה
      else await updateItem(item.id, { ...patch, ...(status ? { status } : {}) }); // סתם שמירה
      if (warn) { setErr(warn); setBusy(false); return; }                  // לא סוגרים – שיראו ויוכלו לנסות שוב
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
        {note && <p className="note small fixnote">הערת נחמי: {note}</p>}  {/* מה ביקשה לתקן */}
        {admin && <label className="field">{isCoupon ? 'בתוקף עד' : 'עד מתי להציג (לפרסום בתשלום)'}<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>}
        {canPlan && <label className="field">שיעלה לבד ביום ובשעה (לא חובה)
          <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>}
        {canPlan && at && <p className="note small">לוחצים "שמירה", והוא יעלה לקהילה לבד. בשבת ובחג לא עולה כלום, ואז זה עולה אחרי צאת השבת או החג. <button type="button" className="link" onClick={() => setAt('')}>לבטל את התזמון</button></p>}
        {err && <p className="err" role="alert">{err}</p>}              {/* שגיאה מוכרזת */}
        <button className="btn wide" disabled={busy} onClick={() => save()}>{busy ? "רגע…" : "שמירה"}</button>
        {!admin && <button className="btn wide" style={{ marginTop: 10 }} disabled={busy} onClick={() => save('pending_review')}>✓ תיקנתי – לשלוח שוב לאישור</button>}
        {!admin && <p className="note small">כדי להחליף את הסרטון עצמו – מעלים קובץ חדש ב"להעלות" (בשם קצת אחר), ואת זה אפשר להשאיר.</p>}
        {admin && <SaveToPhone item={item} />}                            {/* הורדה לטלפון – רק להנהלה */}
        {admin && <ShareStatus item={item} />}                            {/* לשתף לסטטוס בוואטסאפ */}
        {admin && <div className="two" style={{ marginTop: 10 }}>
          {item.status !== 'published'
            ? <button className="btn ghost" disabled={busy} onClick={() => save('published')}>לפרסם בקהילה</button>
            : <button className="btn ghost" disabled={busy} onClick={() => save('archived')}>להוריד מהקהילה</button>}
          {item.status !== 'draft' && <button className="btn ghost" disabled={busy} onClick={() => save('draft')}>להחזיר לספרייה</button>}
        </div>}
      </div>
    </div>
  );
}
