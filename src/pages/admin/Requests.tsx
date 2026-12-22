// "בקשות מהקהל": כל הטפסים שנשלחו (פרסום, יד 2, שידוכים, אבידות, ערכות שבת, התנדבות) ברשימה אחת.
import { useEffect, useState } from 'react';                               // כלים של React
import { useNavigate } from 'react-router-dom';                            // מעבר למסך ההעלאה
import { canPublish, clientNote, isPaid, toDraft } from '../../lib/from-request'; // בקשה → פרסום / לקוח
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { listRequests, photoBlob, photoUrl, requestToClient, setRequestStatus } from '../../lib/admin';
import { drop, fresh, keep, recall } from '../../lib/memory';            // מה שכבר נטען – מיד
import { ILS, KIND_LABEL, type RequestKind } from '../../lib/forms';
import type { PublicRequest } from '../../lib/types';
import { LoadFailed } from '../../components/LoadFailed';              // הודעת "לא הצלחנו לטעון"

const EMPTY = {                                                            // מה כתוב כשלשונית ריקה
  new: 'אין בקשות חדשות כרגע 🌿 כשמישהו ישלח טופס, הוא יופיע כאן',
  handled: 'עוד אין כאן בקשות. מה שתסמני "✓ טופל" יעבור לכאן',
  spam: 'אין כאן כלום 👍',
} as const;

const FIELD_LABEL: Record<string, string> = {                              // שמות שדות בעברית (לתצוגה)
  months: 'חודשים', photo_shoot: 'צילום סושיאל', coverage: 'הגעה לסיקור', extras: 'תוספות', graphics: 'גרפיקה', text: 'פרטים',
  for: 'עבור', relation: 'קרבה', relation_other: 'קרבה (אחר)', people: 'נפשות', age_min: 'מגיל', age_max: 'עד גיל',
  reason: 'סיבה', referred_by: 'הופנו ע״י', days: 'ימים', hours: 'שעות', hours_exact: 'שעות מדויקות', skills: 'יודעת', wish: 'רוצה', total: 'סה״כ', purpose: 'לישועה', names: 'שמות',
};

export default function Requests() {
  return <StaffOnly admin><RequestsInner /></StaffOnly>;
}

function RequestsInner() {
  const [status, setStatus] = useState<'new' | 'handled' | 'spam'>('new');  // לשונית
  const [list, setList] = useState<PublicRequest[] | null>(() => recall<PublicRequest[]>('req:new') ?? null);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);                             // הטעינה נכשלה?
  useEffect(() => {                                                        // טוען את הלשונית
    let alive = true;                                                      // מגן: תשובה של לשונית קודמת לא דורסת את החדשה
    fresh('req:' + status, () => listRequests(status)).then((v) => { if (alive) { setList(v); setFailed(false); } }, () => alive && setFailed(true)); // נכשל → הודעה עם "לנסות שוב" (ולא "אין בקשות")
    return () => { alive = false; };                                       // עברו לשונית / יצאו מהמסך – מתעלמים מהתשובה הישנה
  }, [status, tick]);

  return (
    <>
      <TopBar title="בקשות מהקהל" />
      <main className="page">
        <div className="tabs">
          {([['new', 'חדשות'], ['handled', 'טופלו'], ['spam', 'ספאם']] as const).map(([k, l]) =>
            <button key={k} className={'tab' + (k === status ? ' on' : '')} aria-pressed={k === status} onClick={() => { if (k !== status) { setStatus(k); setList(recall<PublicRequest[]>('req:' + k) ?? null); setFailed(false); } }}>{l}</button>)} {/* לשונית חדשה → "טוען…"; הנבחרת מוכרזת */}
        </div>
        {list && <PrayerList list={list} />}                              {/* שמות לתפילה – רשימה אחת להעתקה */}
        {failed ? <LoadFailed what="את הבקשות" onRetry={() => { setFailed(false); setTick((t) => t + 1); }} /> // לא הצלחנו לטעון
          : !list ? <p className="note">טוען…</p> : !list.length ? <p className="note">{EMPTY[status]}</p> :
          list.map((r) => <Card key={r.id} r={r} onChange={() => {                             // סומן → יורד מהרשימה מיד
            const left = list.filter((x) => x.id !== r.id);
            drop('req:'); drop('counts'); keep('req:' + status, left); setList(left); setTick((t) => t + 1);
          }} />)}
      </main>
    </>
  );
}

export function prayerText(list: PublicRequest[]): string {              // כל השמות לתפילה, מקובצים לפי ישועה
  const by = new Map<string, string[]>();                                  // ישועה → שמות
  for (const r of list) {
    if (r.kind !== 'prayer_names') continue;                               // רק טופס השמות
    const p = String(r.data.purpose ?? 'שמות לתפילה');                     // לאיזו ישועה (בטופס החופשי – בלי חלוקה)
    const names = String(r.data.names ?? '').split(/\n+/).map((x) => x.trim()).filter(Boolean); // שם בכל שורה
    by.set(p, [...(by.get(p) ?? []), ...names]);                           // מצרפים לקבוצה
  }
  return [...by].map(([p, n]) => `${p}:\n${[...new Set(n)].join('\n')}`).join('\n\n'); // בלי כפילויות
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!); // טקסט בטוח לדף

export function printPage(text: string): string {                        // דף הדפסה נקי: כותרת לכל ישועה, שמות בשתי עמודות
  const date = new Date().toLocaleDateString('he-IL');                    // תאריך היום
  const parts = text.split('\n\n').map((block) => {                      // כל קבוצה
    const [head, ...names] = block.split('\n');                           // כותרת + שמות
    return `<h2>${esc(head.replace(/:$/, ''))}</h2><ol>${names.map((n) => `<li>${esc(n)}</li>`).join('')}</ol>`;
  }).join('');
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>שמות לתפילה ${date}</title>
<style>body{font-family:Arial,sans-serif;margin:24px;color:#222}h1{font-size:22px;margin:0 0 4px}small{color:#666}
h2{font-size:17px;border-bottom:1px solid #999;padding-bottom:3px;margin:18px 0 6px;break-after:avoid}
ol{columns:2;column-gap:32px;margin:0;padding-inline-start:22px}li{font-size:15px;line-height:1.7;break-inside:avoid}</style></head>
<body><h1>🙏 שמות לתפילה</h1><small>${date}</small>${parts}</body></html>`;
}

function printNames(text: string) {                                      // פותח את הדף ומדפיס (משם: "שמירה כ-PDF")
  const w = window.open('', '_blank');                                    // חלון חדש
  if (!w) return;                                                         // נחסם – לא עושים כלום
  w.document.write(printPage(text)); w.document.close();                  // הדף
  w.focus(); setTimeout(() => w.print(), 300);                            // חלון ההדפסה
}

function PrayerList({ list }: { list: PublicRequest[] }) {                 // כפתור "להעתיק את כל השמות"
  const [done, setDone] = useState(false);                                 // הועתק?
  const text = prayerText(list);                                           // הרשימה
  if (!text) return null;                                                  // אין שמות בלשונית – לא מציגים
  const count = text.split('\n').filter((l) => l && !l.endsWith(':')).length; // כמה שמות
  return (
    <div className="req">
      <p><b>🙏 שמות לתפילה: {count}</b></p>
      <button className="btn small" onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true), () => setDone(false))}>📋 להעתיק את כל השמות</button>
      <button className="btn ghost small" onClick={() => printNames(text)}>🖨️ להדפסה / PDF</button>
      {done && <p className="note ok small" role="status">הועתק ✓ אפשר להדביק בוואטסאפ או בפתקים</p>}
    </div>
  );
}

function Card({ r, onChange }: { r: PublicRequest; onChange: () => void }) {  // כרטיס בקשה אחת
  const [img, setImg] = useState<string | null>(null);                     // קישור לתמונה (נטען בלחיצה)
  const [err, setErr] = useState<string | null>(null);                     // שגיאה בכרטיס הזה
  const [busy, setBusy] = useState(false);                                 // שומר עכשיו (שלא ילחצו פעמיים)
  const [info, setInfo] = useState<string | null>(null);                   // "נוסף ללקוחות"
  const navigate = useNavigate();
  const toPublish = async () => {                                          // "להפוך לפרסום": פותח את ההעלאה עם הכול בפנים (שום דבר לא עולה עדיין)
    setBusy(true); setErr(null);
    try { const photo = r.photo_path ? await photoBlob(r.photo_path) : undefined; keep('draft', toDraft(r, photo)); navigate('/admin/upload'); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const toClient = async () => {                                           // "להוסיף ללקוחות"
    setBusy(true); setErr(null);
    try { const c = await requestToClient(r.id, clientNote(r)); setInfo(c.existed ? `כבר רשום אצלך: ${c.name}, לקוח ${c.num}` : `נוסף ללקוחות ✓ מספר ${c.num}`); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const phone = r.phone.replace(/^0/, '972');                              // מספר בינלאומי לוואטסאפ
  const set = async (s: 'new' | 'handled' | 'spam') => {                  // "טופל" / "ספאם" / "לחדשות"
    setBusy(true); setErr(null);
    try { await setRequestStatus(r.id, s); onChange(); }                    // הצליח → הרשימה מתרעננת
    catch { setErr('לא נשמר. בדקי שיש אינטרנט ונסי שוב'); }                // נכשל → אומרים, ולא שותקים
    finally { setBusy(false); }
  };
  const openPhoto = async () => {                                          // "להציג את התמונה"
    setErr(null);
    const u = await photoUrl(r.photo_path!).catch(() => null);             // קישור זמני לתמונה
    if (u) setImg(u); else setErr('לא הצלחנו לפתוח את התמונה. נסי שוב בעוד רגע'); // לא נפתחה → אומרים
  };
  const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v)); // רשימה → "א, ב"; אחרת כמו שהוא

  return (
    <article className="req">
      <header><b>{KIND_LABEL[r.kind as RequestKind] ?? r.kind}</b><small>{new Date(r.created_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</small></header>
      <p><b>{r.name}</b> · <a href={`tel:${r.phone}`} dir="ltr">{r.phone}</a></p>
      {r.for_shabbat && <p className="pill">לשבת {new Date(r.for_shabbat).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</p>}
      <dl>{Object.entries(r.data).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)).map(([k, v]) => (
        <div key={k}><dt>{FIELD_LABEL[k] ?? k}</dt><dd>{k === 'total' ? ILS(Number(v)) : show(v)}</dd></div>))}</dl>
      {r.photo_path && (img ? <img src={img} alt="התמונה שצורפה" className="req-img" />
        : <button className="link" onClick={openPhoto}>📷 להציג את התמונה</button>)}
      <div className="req-actions">
        <a className="btn small" href={`https://wa.me/${phone}`} target="_blank" rel="noopener">וואטסאפ</a>
        {r.status !== 'spam' && canPublish(r) && <button className="btn small" disabled={busy} onClick={toPublish}>📣 להפוך לפרסום</button>}
        {r.status !== 'spam' && isPaid(r) && !info && <button className="btn ghost small" disabled={busy} onClick={toClient}>💼 להוסיף ללקוחות</button>}
        {r.status !== 'handled' && <button className="btn ghost small" disabled={busy} onClick={() => set('handled')}>✓ טופל</button>}
        {r.status !== 'new' && <button className="btn ghost small" disabled={busy} onClick={() => set('new')}>להחזיר לחדשות</button>}
        {r.status === 'new' && <button className="btn ghost small" disabled={busy} onClick={() => set('spam')}>ספאם</button>}
      </div>
      {info && <p className="note ok small" role="status">{info}</p>}
      {err && <p className="err" role="alert">{err}</p>}                  {/* מה השתבש בכרטיס הזה */}
    </article>
  );
}
