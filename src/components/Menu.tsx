// התפריט (שלושת הפסים): נפתח מצד ימין. כל אחד רואה רק את מה ששלו – קהל, נחמי או עורך.
import { useEffect, useRef, useState } from 'react';                       // כלים של React
import { Link } from 'react-router-dom';                                   // מעבר בין מסכים
import { useAuth } from '../lib/auth';                                     // מי מחובר
import { useCorners } from '../lib/visible';                               // הפינות (כמו הקהל – רק הגלויות)
import { supabase } from '../lib/supabase';                                // לספירת "מחכה" ו"בקשות"
import { keep, recall } from '../lib/memory';                              // המספרים מהפעם הקודמת – מיד
import { useModal } from '../lib/useModal';                                // פוקוס פנימה, Esc, הקפאת המסך מאחור

export const STUDIO_URL = `${import.meta.env.BASE_URL}studio/`;           // סטודיו העריכה – בתוך המערכת, נפתח בכניסת הצוות (scripts/import_studio.py)
const CRM_URL = `${import.meta.env.BASE_URL}crm/`;                         // ניהול הלקוחות – בתוך המערכת, מחובר למסד

function L({ to, children, n, onClose }: { to: string; children: string; n?: number; onClose: () => void }) { // שורה בתפריט
  return <Link to={to} className="m-item" onClick={onClose}>{children}{!!n && <em className="count">{n}</em>}</Link>;
}
function A({ href, children }: { href: string; children: string }) { // מסך נפרד באותה אפליקציה (אותה לשונית)
  return <a href={href} className="m-item">{children}</a>;
}

export function Menu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { role, name, canCrm, asPublic, setAsPublic, signOut, session } = useAuth(); // מי אני
  const corners = useCorners();                                            // הפינות (קהל / "כמו הקהל" – בלי המוסתרות)
  const staffView = !!role && !asPublic;                                   // מציגים תפריט צוות?
  const [counts, setCounts] = useState(() => recall<{ pending: number; requests: number; sort?: number }>('counts') ?? { pending: 0, requests: 0 });       // מספרים על הכפתורים

  useEffect(() => {                                                        // כשהתפריט נפתח אצל נחמי – סופרים מה מחכה
    if (!open || role !== 'admin') return;
    let alive = true;
    Promise.all([
      supabase.from('items').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'), // כמה מחכים לאישור
      supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'new'),        // כמה בקשות חדשות
      supabase.from('items').select('id', { count: 'exact', head: true }).eq('source', 'sort').is('corner_id', null).eq('status', 'draft'), // כמה סרטונים מחכים למיון
    ]).then(([a, b, c]) => { if (alive) setCounts(keep('counts', { pending: a.count ?? 0, requests: b.count ?? 0, sort: c.count ?? 0 })); });
    return () => { alive = false; };
  }, [open, role]);

  const box = useRef<HTMLElement>(null);                                   // המגירה עצמה
  useModal(open, box, onClose);                                            // פוקוס נכנס, Esc סוגר, הדף מאחור קפוא, ובסגירה חוזרים ל-☰

  return (
    <>
      <div className={'m-shade' + (open ? ' on' : '')} onClick={onClose} aria-hidden data-modal-keep />  {/* רקע כהה – לחיצה סוגרת (לא קופא) */}
      <nav ref={box} id="main-menu" tabIndex={-1} className={'menu' + (open ? ' on' : '')} aria-label="תפריט" aria-hidden={!open} inert={!open}> {/* מקבל פוקוס בפתיחה */}
        <div className="m-head">
          <img src={`${import.meta.env.BASE_URL}brand-logo.png`} alt="" />          {/* הלוגו של נחמי */}
          <div><b>הקהילה של נחמי</b>{role && <small>שלום {name ?? ''}</small>}</div>
          <button className="m-close" onClick={onClose} aria-label="סגירת התפריט">סגירה</button>
        </div>

        {staffView && role === 'admin' && (                               // ----- נחמי: רק מה שכל יום -----
          <section>
            <h3>הניהול שלי</h3>
            <L onClose={onClose} to="/admin/today">היום שלי</L>
            <L onClose={onClose} to="/admin/review" n={counts.pending}>מחכה לאישור</L>
            <L onClose={onClose} to="/admin/upload">להעלות</L>              {/* בפנים: גם "לשלוח למיון" */}
            <L onClose={onClose} to="/admin/sort" n={counts.sort ?? 0}>למיון</L> {/* הסרטונים שיודי העלה */}
            <L onClose={onClose} to="/admin/library">ספרייה</L>
            <L onClose={onClose} to="/admin/requests" n={counts.requests}>בקשות מהקהל</L>
            <details className="m-more"><summary className="m-item">לסטטוס</summary> {/* כלים לסטטוס בוואטסאפ */}
              <L onClose={onClose} to="/admin/shabbat">זמני שבת לסטטוס</L>
              <L onClose={onClose} to="/admin/wa-link">קישור לסטטוס</L>
            </details>
            <details className="m-more"><summary className="m-item">עוד</summary> {/* מה שלא צריך כל יום. ההגרלה – בפינת "הגרלות" */}
              <L onClose={onClose} to="/admin/stats">כמה נכנסו</L>
              <L onClose={onClose} to="/admin/team">צוות</L>
              <L onClose={onClose} to="/admin/backup">גיבוי לדרייב</L>
              <A href={STUDIO_URL}>סטודיו עריכה</A>
              <A href={CRM_URL}>לקוחות</A>
            </details>
          </section>
        )}
        {staffView && role === 'editor' && (                              // ----- עורך (יודי / סביון) -----
          <section>
            <h3>עבודה</h3>
            <L onClose={onClose} to="/admin/upload">להעלות לאישור של נחמי</L>
            <L onClose={onClose} to="/admin/library">מה שלחתי</L>
            <A href={STUDIO_URL}>סטודיו עריכה</A>
            <details className="m-more"><summary className="m-item">לסטטוס</summary> {/* כלים לסטטוס בוואטסאפ */}
              <L onClose={onClose} to="/admin/shabbat">זמני שבת לסטטוס</L>
              <L onClose={onClose} to="/admin/wa-link">קישור לסטטוס</L>
            </details>
            <details className="m-more"><summary className="m-item">עוד</summary> {/* מה שלא צריך כל יום */}
              <L onClose={onClose} to="/admin/team">צוות וקישורי כניסה</L>
              {canCrm && <A href={CRM_URL}>לקוחות</A>}
            </details>
          </section>
        )}
        {role && (                                                         // מתג "לראות כמו הקהל"
          <button className="m-item m-toggle" onClick={() => { setAsPublic(!asPublic); onClose(); }}>
            {asPublic ? 'חזרה למסך שלי' : 'לראות כמו הקהל'}
          </button>
        )}

        <section>                                                          {/* ----- לכולם ----- */}
          <h3>הקהילה</h3>
          <L onClose={onClose} to="/">דף הבית</L>
          <L onClose={onClose} to="/new">חדש</L>
          <L onClose={onClose} to="/liked">השמורים שלי</L>
          <L onClose={onClose} to="/publish">פרסום בקהילה</L>
          {(corners.data ?? []).filter((c) => !c.parent_id).map((c) => (   // כל הפינות
            <L key={c.id} onClose={onClose} to={`/c/${c.id}`}>{c.title}</L>
          ))}
        </section>

        <div className="m-foot">
          {session ? <button className="link" onClick={() => { signOut(); onClose(); }}>יציאה מהחשבון</button>
                   : <Link className="link" to="/login" onClick={onClose}>כניסת צוות</Link>}
        </div>
      </nav>
    </>
  );
}
