// "להעלות": בוחרים קובץ, בוחרים פינה, וזהו. נחמי – מתפרסם מיד (או נשמר בספרייה). עורך – נשלח לנחמי לאישור.
// הקובץ עולה לאחסון של האפליקציה (Supabase) – בלי דרייב ובלי חלון של גוגל.
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { useAuth } from '../../lib/auth';                                  // מי מעלה
import { useCached } from '../../lib/cache';                               // הפינות
import { getCorners } from '../../lib/api';
import { makeThumb, removeMedia, uploadMedia, uploadThumb } from '../../lib/storage'; // העלאה לאחסון + תמונה ממוזערת
import { drop, recall } from '../../lib/memory';                           // טיוטה מוכנה (מבקשה / משיתוף)
import type { Draft } from '../../lib/from-request';
import { hasMonth, monthName } from '../../lib/months';                   // החודש של הפרסום
import { couponTitle } from '../../lib/coupon';                          // השם של קופון נבנה לבד
import { cleanUrl } from '../../lib/url';                                // קישור תקין בלבד
import { addDay, ilToday } from '../../lib/weather';
import { ilToIso, when } from '../../lib/schedule';                        // "יעלה לבד ב…"
import { createItem, setRequestStatus, titleTaken } from '../../lib/admin'; // יצירת פריט במסד
import type { ItemKind } from '../../lib/types';

export default function Upload() {
  return <StaffOnly><UploadInner /></StaffOnly>;
}

function UploadInner() {
  const { role } = useAuth();                                              // נחמי או עורך
  const corners = useCached('corners', getCorners);
  const [draft] = useState(() => recall<Draft>('draft'));                  // הגיע מוכן?
  useEffect(() => { drop('draft'); }, []);                                 // פעם אחת בלבד
  const [reqId, setReqId] = useState(draft?.requestId);                    // מאיזו בקשה (תסומן "טופל")
  const [at, setAt] = useState('');                                        // מתי שיעלה לבד
  const [file, setFile] = useState<File | null>(draft?.file ?? null);                     // הקובץ שנבחר
  const [title, setTitle] = useState(draft?.title ?? draft?.file?.name.replace(/\.[^.]{1,5}$/, '').replace(/[_-]+/g, ' ') ?? ''); // שם
  const [picked, setCorner] = useState<string | null>(draft?.cornerId ?? null); // פינה שנבחרה (או הפינה שממנה הגיעו)
  const corner = picked ?? corners.data?.find((c) => c.title === draft?.corner)?.id ?? ''; // או הפינה שמתאימה לבקשה
  const [until, setUntil] = useState(draft?.until ?? '');                  // עד תאריך (לפרסום בתשלום)
  const [body, setBody] = useState(draft?.body ?? '');                     // טקסט (למתכון/הסבר)
  const [link, setLink] = useState('');                                    // קישור (הופך לכפתור)
  const [month, setMonth] = useState(() => ilToday().slice(0, 7));          // החודש של הפרסום
  const isAd = /פרסומ/.test(corners.data?.find((c) => c.id === corner)?.title ?? ''); // פינת הפרסומים
  const isCoupon = /קופונ/.test(corners.data?.find((c) => c.id === corner)?.title ?? ''); // פינת הקופונים
  const [code, setCode] = useState('');                                    // קוד הקופון
  const [store, setStore] = useState('');                                  // שם החנות
  const [deal, setDeal] = useState('');                                    // מה ההנחה
  const coupon = isCoupon && code.trim() ? code.trim() : null;
  const monthOpts = useMemo(() => { const m = ilToday().slice(0, 7); return [-2, -1, 0, 1, 2].map((n) => addDay(m + '-15', n * 30).slice(0, 7)); }, []); // חודשיים אחורה וקדימה
  const [pct, setPct] = useState<number | null>(null);                     // אחוזי העלאה
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const options = useMemo(() => {                                          // רשימת פינות: ראשיות ומתחתן פינות-משנה
    const all = corners.data ?? [];
    return all.filter((c) => !c.parent_id).flatMap((p) => [p, ...all.filter((c) => c.parent_id === p.id)]);
  }, [corners.data]);

  function pick(f?: File) {                                                // בחירת קובץ
    if (!f) return;
    setFile(f); setDone(null); setMsg(null);
    if (!title) setTitle(f.name.replace(/\.[^.]{1,5}$/, '').replace(/[_-]+/g, ' ')); // שם התחלתי מהקובץ
  }

  async function go(publish: boolean) {                                    // העלאה (publish = לפרסם מיד)
    if (isCoupon && (!store.trim() || !deal.trim() || !coupon)) { setMsg('בקופון צריך למלא: שם החנות, מה ההנחה, והקוד'); return; }
    if ((!file && !body.trim() && !link.trim() && !coupon) || !(isCoupon || title.trim()) || !corner) { setMsg('צריך קובץ, טקסט או קישור, וגם שם ופינה'); return; }
    let url: string | null; try { url = cleanUrl(link); } catch (e) { setMsg((e as Error).message); return; } // קישור שבור – לא עולה
    const name = isCoupon ? couponTitle(store, deal) : title.trim() + (isAd && !hasMonth(title) ? ` – ${monthName(month)}` : ''); // לפרסום מוסיפים את החודש לשם
    const plan = role === 'admin' && publish && at ? ilToIso(at) : null;   // לתזמן במקום לפרסם עכשיו
    if (plan && Date.parse(plan) <= Date.now()) { setMsg('השעה הזו כבר עברה. בוחרים זמן עתידי, או מוחקים את השעה כדי לפרסם עכשיו'); return; }
    if (file && file.size > 50 * 1048576) { setMsg('הקובץ גדול מדי (עד 50MB). מקצרים או מכווצים את הסרטון ומנסים שוב'); return; } // התקרה של האחסון
    const now = role === 'admin' && publish && !plan;                               // מתפרסם עכשיו?
    const kind: ItemKind = !file ? (body.trim() || (coupon && !link.trim()) ? 'text' : 'link') : file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : 'file'; // סוג
    setMsg(null); setPct(0);
    let upPath: string | null = null;                                      // הקובץ שעלה (אם המסד ייכשל – נמחק)
    try {
      if (await titleTaken(name, corner)) throw new Error('כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם'); // לפני ההעלאה – לא אחרי
      const thumb = file ? makeThumb(file) : null;                                       // תמונה ממוזערת – במקביל להעלאה
      if (file) upPath = await uploadMedia(file, (p) => setPct(p * 0.95));          // לאחסון, עם התקדמות (5% אחרונים – שמירה)
      const t = await thumb;                                               // התמונה הממוזערת מוכנה?
      const thumbPath = t ? await uploadThumb(t) : null;                   // שומרים אותה (אם לא הצליח – בלי תמונה)
      await createItem({                                                   // ולמסד (תאריך הפרסום נקבע במסד)
        title: name, corner_id: corner, kind, url, storage_path: upPath, thumb_path: thumbPath, mime: file?.type || null, size_bytes: file?.size ?? null,
        ...(coupon ? { coupon_code: coupon, coupon_store: store.trim(), coupon_deal: deal.trim() } : {}),
        body: body.trim() || null, source: 'upload', expires_at: until ? new Date(until + 'T23:59:00').toISOString() : null,
        ...(plan ? { publish_at: plan } : {}),                             // יעלה לבד בשעה שנבחרה
        status: role === 'admin' ? (now ? 'published' : 'draft') : 'pending_review', // נחמי מחליטה; עורך → לאישור
        published_to: now ? ['community'] : [],
      });
      upPath = null;                                                       // נשמר – הקובץ נשאר
      drop('lib:'); drop('today');                                         // הרשימות ייטענו מחדש
      let tail = '';                                                       // מה קרה עם הבקשה
      if (reqId && publish) {                                              // הגיע מבקשה → היא טופלה
        try { await setRequestStatus(reqId, 'handled'); drop('req:'); drop('counts'); tail = '. הבקשה סומנה "טופל"'; }
        catch { tail = '. את הבקשה צריך לסמן "טופל" ידנית'; }
      }
      setDone(plan ? `תוזמן ✓ יעלה ${when(plan)}${tail}` : tail ? `עלה לקהילה ✓${tail}` : role === 'admin' ? (publish ? 'עלה לקהילה ✓' : 'נשמר בספרייה ✓') : 'נשלח לנחמי לאישור ✓');
      setFile(null); setTitle(''); setBody(''); setLink(''); setCode(''); setStore(''); setDeal(''); setUntil(''); setAt(''); setReqId(undefined); setCorner(corner);              // מוכן לקובץ הבא
    } catch (e) {
      setMsg((e as Error).message);
      if (upPath) removeMedia(upPath).catch(() => {});                     // עלה אבל לא נשמר → נמחק (שלא יישאר יתום)
    }
    finally { setPct(null); }
  }

  return (
    <>
      <TopBar title={role === 'admin' ? 'להעלות' : 'להעלות לאישור של נחמי'} />
      <main className="page">
        {done && <p className="pill ok" role="status">{done}</p>}           {/* "עלה" מוכרז לקורא מסך */}
        {reqId && <p className="pill">מבקשה מהקהל. בדקי שהכול נכון לפני שזה עולה</p>}
        <label className="field photo">הקובץ
          {file ? <span className="drop">📎 {file.name} · {(file.size / 1048576).toFixed(1)}MB</span> : <span className="drop">⬆️ לבחירת סרטון / תמונה / PDF (עד 50MB), או רק קישור או טקסט למטה</span>}
          <input type="file" accept="video/*,image/*,application/pdf" onChange={(e) => pick(e.target.files?.[0])} /></label>
        {!isCoupon && <label className="field">שם<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>}
        <label className="field">לאיזו פינה?
          <select value={corner} onChange={(e) => setCorner(e.target.value)}>
            <option value="">בחרו פינה…</option>
            {options.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.icon ?? ''} {c.title}</option>)}
          </select></label>
        {isAd && !hasMonth(title) && <label className="field">של איזה חודש? (מתווסף לשם, כדי שיהיה קל למצוא)
          <select value={month} onChange={(e) => setMonth(e.target.value)}>{monthOpts.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>}
        {isCoupon && <label className="field">שם החנות<input value={store} onChange={(e) => setStore(e.target.value)} maxLength={60} /></label>}
        {isCoupon && <label className="field">מה ההנחה<input value={deal} onChange={(e) => setDeal(e.target.value)} placeholder="10% על הכול" maxLength={60} /></label>}
        {isCoupon && <label className="field">קוד הקופון (הקהל מעתיק אותו בלחיצה)<input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} autoCapitalize="off" /></label>}
        <details className="help-sec more" open={isCoupon || !!draft?.body || !!draft?.until || (!!draft && !draft.file) || undefined}> {/* מה שלא חובה – סגור, שהטופס יהיה קצר */}
          <summary>{isCoupon ? 'קישור, תנאים ותוקף' : 'עוד אפשרויות: טקסט, קישור, תאריכים'}</summary>
          <label className="field">{isCoupon ? 'קישור לחנות (לא חובה)' : 'קישור (לא חובה)'}<input type="url" inputMode="url" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" maxLength={1000} /></label>
          <label className="field">טקסט (לא חובה)<textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={isCoupon ? 'תנאים, למי זה מתאים…' : 'מתכון, הסבר, פרטי קשר…'} maxLength={5000} /></label>
          <label className="field">{isCoupon ? 'בתוקף עד (אחרי התאריך הוא יורד לבד)' : 'פרסום בתשלום? עד מתי להציג (לא חובה)'}<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
          {role === 'admin' && <label className="field">שיעלה לבד ביום ובשעה (לא חובה)<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>}
          {role === 'admin' && at && <p className="note small">בשבת ובחג לא עולה כלום. מה שתוזמן לאז יעלה אחרי צאת השבת או החג. <button type="button" className="link" onClick={() => setAt('')}>לבטל את התזמון</button></p>}
        </details>
        {corners.error && <p className="err" role="alert">לא הצלחנו לטעון את רשימת הפינות. בדקו שיש אינטרנט ונסו שוב</p>}
        {pct !== null && <div className="progress" role="progressbar" aria-label="העלאה" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}><i style={{ width: `${Math.round(pct * 100)}%` }} /><span>{Math.round(pct * 100)}%</span></div>} {/* פס התקדמות שקורא מסך מבין */}
        {msg && <p className="err" role="alert">{msg}</p>}               {/* שגיאה מוכרזת */}
        {role === 'admin' ? (
          <div className="two">
            <button className="btn" disabled={pct !== null} onClick={() => go(true)}>{at ? 'לתזמן' : 'לפרסם בקהילה'}</button>
            <button className="btn ghost" disabled={pct !== null} onClick={() => go(false)}>רק לשמור בספרייה</button>
          </div>
        ) : <button className="btn wide" disabled={pct !== null} onClick={() => go(false)}>לשלוח לנחמי לאישור</button>}
      </main>
    </>
  );
}
