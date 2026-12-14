// "עוד לא בקהילה": מה ששמור בספרייה לפינה הזו. עד 8 – ממש בתוך הפינה. יותר – כפתור אחד לתיקייה המסודרת בספרייה. רק להנהלה.
import { useEffect, useState } from 'react';                     // כלים של React
import { Link } from 'react-router-dom';                         // קישור לספרייה
import { ItemCard } from './ItemCard';                           // כרטיס
import CardTools from './CardTools';                             // הכפתורים מתחת לכרטיס
import { cornerStock } from '../lib/admin';                      // מה שבספרייה
import { fresh, recall } from '../lib/memory';                   // מה שכבר נטען – מיד
import { kindOf, kindsIn } from '../lib/kinds';                   // קטגוריות לפי השם
import { dayOf } from '../lib/months';                           // התאריך שבשם
import { ilToday } from '../lib/weather';                        // היום בישראל
import type { Item } from '../lib/types';

const MAX = 8;                                                   // יותר מזה – לא מעמיסים על הפינה

export default function CornerStock({ ids }: { ids: string[] }) {
  const key = `lib:corner:${ids.join()}`;                        // שם בזיכרון (מתרענן עם הספרייה)
  const [list, setList] = useState<Item[] | null>(() => recall<Item[]>(key) ?? null); // הרשימה
  const [failed, setFailed] = useState(false);                   // לא נטען
  const [kind, setKind] = useState('');                          // איזה סוג מוצג (ריק = הכול)
  useEffect(() => {                                              // טרי מהמסד
    let alive = true;
    fresh(key, () => cornerStock(ids)).then((l) => alive && setList(l), () => alive && setFailed(true));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (failed && !list) return <p className="err" role="alert">מה ששמור בספרייה לא נטען. בודקים שיש אינטרנט ונכנסים שוב</p>;
  if (!list?.length) return null;                                // אין כלום – לא מציגים
  if (list.length > MAX) return (                                // הרבה → לספרייה, לפי קטגוריות
    <section className="missing" aria-label="עוד לא בקהילה">
      <p><b>📚 {list.length} סרטונים שמורים לפינה הזו</b><br />רק הצוות רואה אותם. הקהל לא.</p>
      <Link className="btn wide" to={`/admin/library?folder=${ids[0]}`}>לפתוח בספרייה, לפי קטגוריות</Link>
    </section>);

  const today = ilToday();
  const rank = (i: Item) => { const d = dayOf(i.title); return !d ? 1 : d >= today ? 0 : 2; }; // היום והלאה, בלי תאריך, מה שעבר
  const sorted = [...list].sort((a, b) => rank(a) - rank(b) || (dayOf(a.title) ?? '').localeCompare(dayOf(b.title) ?? '') * (rank(a) === 2 ? -1 : 1));
  const kinds = kindsIn(list).map((k) => k.name);                // רק קטגוריות שיש
  const shown = kind ? sorted.filter((i) => kindOf(i, list) === kind) : sorted;
  return (
    <section aria-label="עוד לא בקהילה">
      <h2 className="section-title">עוד לא בקהילה ({list.length})</h2>
      <p className="note small stock-note">הקהל עוד לא רואה את אלה. לוחצים "להעלות", וכולם רואים.</p>
      {kinds.length > 1 && <div className="tabs">{['', ...kinds].map((k) => (
        <button key={k} className={'tab' + (k === kind ? ' on' : '')} aria-pressed={k === kind} onClick={() => setKind(k)}>{k || 'הכול'}</button>))}</div>}
      <div className="grid">{shown.map((i) => <div key={i.id}><ItemCard item={i} /><CardTools item={i} /></div>)}</div>
    </section>
  );
}
