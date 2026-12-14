// "עוד לא בקהילה": מה ששמור בספרייה לפינה הזו, ממש בתוך הפינה. כל סרטון עם "להעלות", "לטלפון" ו"לערוך". רק להנהלה.
import { useEffect, useState } from 'react';                     // כלים של React
import { ItemCard } from './ItemCard';                           // כרטיס
import CardTools from './CardTools';                             // הכפתורים מתחת לכרטיס
import { cornerStock } from '../lib/admin';                      // מה שבספרייה
import { fresh, recall } from '../lib/memory';                   // מה שכבר נטען – מיד
import { dayOf } from '../lib/months';                           // התאריך שבשם
import { ilToday } from '../lib/weather';                        // היום בישראל
import type { Item } from '../lib/types';

const KINDS = ['בוקר טוב', 'לילה טוב', 'שבת שלום', 'יצירה', 'מתכון', 'טיפ', 'טריק']; // סוגים לפי תחילת השם
const kindOf = (i: Item) => KINDS.find((k) => i.title.startsWith(k)) ?? 'שאר'; // הסוג של סרטון
const STEP = 8;                                                  // כמה מציגים בכל פעם

export default function CornerStock({ ids }: { ids: string[] }) {
  const key = `lib:corner:${ids.join()}`;                        // שם בזיכרון (מתרענן עם הספרייה)
  const [list, setList] = useState<Item[] | null>(() => recall<Item[]>(key) ?? null); // הרשימה
  const [failed, setFailed] = useState(false);                   // לא נטען
  const [kind, setKind] = useState('');                          // איזה סוג מוצג (ריק = הכול)
  const [n, setN] = useState(STEP);                              // כמה מוצגים
  useEffect(() => {                                              // טרי מהמסד
    let alive = true;
    fresh(key, () => cornerStock(ids)).then((l) => alive && setList(l), () => alive && setFailed(true));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (failed && !list) return <p className="err" role="alert">מה ששמור בספרייה לא נטען. בודקים שיש אינטרנט ונכנסים שוב</p>;
  if (!list?.length) return null;                                // אין כלום – לא מציגים

  const today = ilToday();
  const rank = (i: Item) => { const d = dayOf(i.title); return !d ? 1 : d >= today ? 0 : 2; }; // היום והלאה, בלי תאריך, מה שעבר
  const sorted = [...list].sort((a, b) => rank(a) - rank(b) || (dayOf(a.title) ?? '').localeCompare(dayOf(b.title) ?? '') * (rank(a) === 2 ? -1 : 1));
  const kinds = [...KINDS, 'שאר'].filter((k) => list.some((i) => kindOf(i) === k)); // רק סוגים שיש
  const shown = kind ? sorted.filter((i) => kindOf(i) === kind) : sorted;
  return (
    <section aria-label="עוד לא בקהילה">
      <h2 className="section-title">עוד לא בקהילה ({list.length})</h2>
      <p className="note small stock-note">הקהל עוד לא רואה את אלה. לוחצים "להעלות", וכולם רואים.</p>
      {kinds.length > 1 && <div className="tabs">{['', ...kinds].map((k) => (
        <button key={k} className={'tab' + (k === kind ? ' on' : '')} aria-pressed={k === kind} onClick={() => { setKind(k); setN(STEP); }}>{k || 'הכול'}</button>))}</div>}
      <div className="grid">{shown.slice(0, n).map((i) => <div key={i.id}><ItemCard item={i} /><CardTools item={i} /></div>)}</div>
      {shown.length > n && <button className="btn ghost wide" style={{ marginTop: 14 }} onClick={() => setN(n + STEP * 2)}>להציג עוד ({shown.length - n})</button>}
    </section>
  );
}
