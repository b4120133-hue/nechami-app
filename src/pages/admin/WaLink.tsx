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
        <h2 className="section-title">קישור להורדת האפליקציה</h2>
        <p className="note small">מי שלוחץ מקבל הסבר מדויק לטלפון שלו – גם מתוך וואטסאפ.</p>
        <p className="install-link" dir="ltr" style={{ wordBreak: 'break-all', fontSize: 14 }}>{installLink()}</p>
        <button className="btn wide" onClick={copyInstall}>להעתיק את קישור ההורדה</button>
        {msg && !link && <p className="note small" role="status">{msg}</p>}

        <h2 className="section-title">קישור שפותח צ'אט בוואטסאפ</h2>                {/* החלק השני: מספר → קישור לסטטוס */}
        <p className="note small" style={{ padding: '4px 0' }}>כותבים כאן מספר וואטסאפ, ומקבלים קישור להדביק בסטטוס. מי שלוחץ על הקישור – נפתח לו צ'אט עם המספר הזה, וכל לחיצה נספרת.</p> {/* מה זה עושה, במשפט אחד */}
        <p className="small walink-example">לדוגמה: מפרסמת רוצה שיפנו אליה. כותבים את המספר שלה, מעתיקים את הקישור ומדביקים בסטטוס ליד הפרסום שלה.</p> {/* דוגמה מהחיים */}

        <label className="field">
          <span>מספר וואטסאפ</span>                                          {/* שם השדה – קצר */}
          <input value={raw} onChange={(e) => { setRaw(e.target.value); setMsg(''); }}  // בכל שינוי – בונים מחדש
            placeholder="למשל 050-1234567" inputMode="tel" dir="ltr" aria-describedby="walink-num-hint" />
        </label>
        <p id="walink-num-hint" className="note small">אפשר גם להדביק קישור לקבוצת וואטסאפ.</p> {/* גם קבוצה עובדת */}

        <label className="field">
          <span>של איזה פרסום הקישור? (לא חובה)</span>                       {/* בחירה רשות */}
          <select value={item} onChange={(e) => { setItem(e.target.value); setMsg(''); }} aria-describedby="walink-item-hint">
            <option value="">לא לבחור פרסום</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
          </select>
        </label>
        <p id="walink-item-hint" className="note small">אם בוחרים פרסום, כל לחיצה על הקישור נספרת כצפייה בפרסום הזה. כך רואים כמה פנו בזכותו.</p> {/* מה עושה הבחירה */}

        {raw.trim() && !wa && <p className="note" role="alert">זה לא נראה כמו מספר וואטסאפ. כותבים מספר טלפון, למשל 050-1234567, או מדביקים קישור לקבוצת וואטסאפ.</p>}

        {link && (
          <>
            <h2 className="section-title">הקישור מוכן</h2>                      {/* התוצאה */}
            <p className="body-text" dir="ltr" style={{ wordBreak: 'break-all', fontSize: 14 }}>{link}</p>
            <button className="btn wide" onClick={copy}>להעתיק את הקישור</button>
            {msg && <p className="note small" role="status">{msg}</p>}
          </>
        )}
      </main>
    </>
  );
}
