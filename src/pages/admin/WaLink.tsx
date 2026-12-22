// "קישור לסטטוס": הצוות מכניס מספר וואטסאפ או קישור צ'אט, ומקבל קישור מוכן להדבקה בסטטוס – שכל לחיצה עליו נספרת.
import { useEffect, useState } from 'react';                              // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { listItems } from '../../lib/admin';
import { statusLink, toWhatsapp } from '../../lib/walink';
import { installLink } from '../../lib/install';                         // הקישור להורדת האפליקציה
import type { Item } from '../../lib/types';

export default function WaLinkPage() {
  return <StaffOnly><Inner /></StaffOnly>;                                 // כל הצוות
}

function Inner() {
  const [raw, setRaw] = useState('');                                      // מה שהוקלד (מספר/קישור)
  const [item, setItem] = useState('');                                    // לאיזה פרסום לקשר (לספירה) – לא חובה
  const [items, setItems] = useState<Item[]>([]);                          // פרסומים אחרונים לבחירה
  const [msg, setMsg] = useState('');                                      // אישור "הועתק"
  useEffect(() => { listItems({ status: ['published'], limit: 50 }).then(setItems, () => {}); }, []); // טוען לרשימה

  const wa = toWhatsapp(raw);                                              // הקישור התקין (או null)
  const link = wa ? statusLink(wa, item || undefined) : '';               // קישור-המעקב להדבקה
  const copyInstall = () => navigator.clipboard.writeText(installLink()).then(() => setMsg('קישור ההורדה הועתק ✓ אפשר להדביק בסטטוס'), () => setMsg('לא הצלחנו להעתיק')); // קישור ההתקנה
  const copy = () => navigator.clipboard.writeText(link).then(() => setMsg('הקישור הועתק ✓ אפשר להדביק בסטטוס'), () => setMsg('לא הצלחנו להעתיק'));

  return (
    <>
      <TopBar title="קישור לסטטוס" />
      <main className="page">
        <h2 className="section-title">📲 קישור להורדת האפליקציה</h2>
        <p className="note small">מי שלוחץ מקבל הסבר מדויק לטלפון שלו – גם מתוך וואטסאפ.</p>
        <p className="install-link" dir="ltr" style={{ wordBreak: 'break-all', fontSize: 14 }}>{installLink()}</p>
        <button className="btn wide" onClick={copyInstall}>📋 להעתיק את קישור ההורדה</button>
        {msg && !link && <p className="note small" role="status">{msg}</p>}

        <h2 className="section-title">💬 קישור לצ'אט בוואטסאפ</h2>
        <p className="note small" style={{ padding: '4px 0' }}>מדביקים בסטטוס וואטסאפ קישור שמעביר אנשים ישר לצ'אט – וכל לחיצה נספרת ב"כמה נכנסו".</p>

        <label className="field">
          <span>מספר וואטסאפ או קישור צ'אט</span>
          <input value={raw} onChange={(e) => { setRaw(e.target.value); setMsg(''); }}  // בכל שינוי – בונים מחדש
            placeholder="05X-XXXXXXX או קישור wa.me / chat.whatsapp.com" inputMode="tel" dir="ltr" />
        </label>

        <label className="field">
          <span>לקשר לפרסום? (לא חובה – כדי לראות כמה לחצו עליו)</span>
          <select value={item} onChange={(e) => { setItem(e.target.value); setMsg(''); }}>
            <option value="">בלי קישור לפרסום מסוים</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
          </select>
        </label>

        {raw.trim() && !wa && <p className="note" role="alert">לא זיהינו מספר או קישור וואטסאפ תקין. אפשר מספר (05...) או קישור wa.me / chat.whatsapp.com.</p>}

        {link && (
          <>
            <h2 className="section-title">הקישור שלך</h2>
            <p className="body-text" dir="ltr" style={{ wordBreak: 'break-all', fontSize: 14 }}>{link}</p>
            <button className="btn wide" onClick={copy}>📋 להעתיק את הקישור</button>
            {msg && <p className="note small" role="status">{msg}</p>}
          </>
        )}
      </main>
    </>
  );
}
