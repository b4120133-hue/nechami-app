// הודעה ליודי (בעל החשבון ב-Supabase): לשדרג לתוכנית Pro – 25$ לחודש. מופיעה כשהוא נכנס, עד שהוא מסמן "שדרגתי".
// הכפתור פותח את דף החיוב של Supabase; את פרטי האשראי יודי מזין שם בעצמו (האפליקציה לא נוגעת בתשלום).
import { useState } from 'react';                                  // כלים של React
import { useAuth } from '../lib/auth';                             // מי מחובר

const DONE = 'nm2:pro-done', LATER = 'nm2:pro-later';               // "שדרגתי" / "אחר כך" (עד מחר)
const BILLING = 'https://supabase.com/dashboard/project/iaexoqubblgancpjhbgz/settings/billing'; // דף החיוב של הפרויקט
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' }); // התאריך בישראל
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }; // זיכרון הדפדפן
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* לא נשמר */ } };

export default function ProNudge() {
  const { role, name } = useAuth();
  const mine = role === 'admin' && /יודי/.test(name ?? '');          // רק ליודי – החשבון והחיוב שלו
  const [hide, setHide] = useState(() => !!get(DONE) || get(LATER) === today()); // כבר שדרג, או "אחר כך" היום
  if (!mine || hide) return null;
  const later = () => { put(LATER, today()); setHide(true); };      // אזכיר מחר
  const done = () => { put(DONE, '1'); setHide(true); };            // לא להציג יותר
  return (
    <div className="sheet-bg">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="pro-title">
        <div className="sheet-head"><b id="pro-title">⬆️ נא לשדרג את האפליקציה</b><button className="icon-btn" onClick={later} aria-label="אחר כך">✕</button></div>
        <p>כדי שהאפליקציה תעלה לאוויר בלי הגבלות (מקום לסרטונים, בלי עצירות), צריך לשדרג את החשבון ב-Supabase לתוכנית <b>Pro – 25$ לחודש</b>.</p>
        <p className="note">לוחצים על הכפתור, נכנסים עם החשבון שלך, בוחרים Pro ומזינים כרטיס אשראי. החשבון מתעדכן מיד.</p>
        <a className="btn wide" href={BILLING} target="_blank" rel="noopener noreferrer">💳 לשדרוג (25$ לחודש)</a>
        <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={done}>✓ שדרגתי</button>
        <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={later}>אחר כך (אזכיר מחר)</button>
      </div>
    </div>
  );
}
