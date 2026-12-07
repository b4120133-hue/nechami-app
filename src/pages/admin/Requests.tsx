// "בקשות מהקהל": כל הטפסים שנשלחו (פרסום, יד 2, שידוכים, אבידות, ערכות שבת, התנדבות) ברשימה אחת.
import { useEffect, useState } from 'react';                               // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { listRequests, photoUrl, setRequestStatus } from '../../lib/admin';
import { ILS, KIND_LABEL, type RequestKind } from '../../lib/forms';
import type { PublicRequest } from '../../lib/types';

const FIELD_LABEL: Record<string, string> = {                              // שמות שדות בעברית (לתצוגה)
  months: 'חודשים', photo_shoot: 'צילום סושיאל', coverage: 'הגעה לסיקור', extras: 'תוספות', graphics: 'גרפיקה', text: 'פרטים',
  for: 'עבור', relation: 'קרבה', relation_other: 'קרבה (אחר)', people: 'נפשות', age_min: 'מגיל', age_max: 'עד גיל',
  reason: 'סיבה', referred_by: 'הופנו ע״י', days: 'ימים', hours: 'שעות', hours_exact: 'שעות מדויקות', skills: 'יודעת', wish: 'רוצה', total: 'סה״כ',
};

export default function Requests() {
  return <StaffOnly admin><RequestsInner /></StaffOnly>;
}

function RequestsInner() {
  const [status, setStatus] = useState<'new' | 'handled' | 'spam'>('new');  // לשונית
  const [list, setList] = useState<PublicRequest[] | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { listRequests(status).then(setList, () => setList([])); }, [status, tick]);

  return (
    <>
      <TopBar title="בקשות מהקהל" />
      <main className="page">
        <div className="tabs">
          {([['new', 'חדשות'], ['handled', 'טופלו'], ['spam', 'ספאם']] as const).map(([k, l]) =>
            <button key={k} className={'tab' + (k === status ? ' on' : '')} aria-pressed={k === status} onClick={() => setStatus(k)}>{l}</button>)} {/* הלשונית הנבחרת מוכרזת */}
        </div>
        {!list ? <p className="note">טוען…</p> : !list.length ? <p className="note">אין בקשות כאן</p> :
          list.map((r) => <Card key={r.id} r={r} onChange={() => setTick((t) => t + 1)} />)}
      </main>
    </>
  );
}

function Card({ r, onChange }: { r: PublicRequest; onChange: () => void }) {  // כרטיס בקשה אחת
  const [img, setImg] = useState<string | null>(null);                     // קישור לתמונה (נטען בלחיצה)
  const phone = r.phone.replace(/^0/, '972');                              // מספר בינלאומי לוואטסאפ
  const set = async (s: 'new' | 'handled' | 'spam') => { await setRequestStatus(r.id, s); onChange(); };
  const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v)); // רשימה → "א, ב"; אחרת כמו שהוא

  return (
    <article className="req">
      <header><b>{KIND_LABEL[r.kind as RequestKind] ?? r.kind}</b><small>{new Date(r.created_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</small></header>
      <p><b>{r.name}</b> · <a href={`tel:${r.phone}`} dir="ltr">{r.phone}</a></p>
      {r.for_shabbat && <p className="pill">לשבת {new Date(r.for_shabbat).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</p>}
      <dl>{Object.entries(r.data).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)).map(([k, v]) => (
        <div key={k}><dt>{FIELD_LABEL[k] ?? k}</dt><dd>{k === 'total' ? ILS(Number(v)) : show(v)}</dd></div>))}</dl>
      {r.photo_path && (img ? <img src={img} alt="התמונה שצורפה" className="req-img" />
        : <button className="link" onClick={async () => setImg(await photoUrl(r.photo_path!))}>📷 להציג את התמונה</button>)}
      <div className="req-actions">
        <a className="btn small" href={`https://wa.me/${phone}`} target="_blank" rel="noopener">וואטסאפ</a>
        {r.status !== 'handled' && <button className="btn ghost small" onClick={() => set('handled')}>✓ טופל</button>}
        {r.status !== 'new' && <button className="btn ghost small" onClick={() => set('new')}>להחזיר לחדשות</button>}
        {r.status === 'new' && <button className="btn ghost small" onClick={() => set('spam')}>ספאם</button>}
      </div>
    </article>
  );
}
