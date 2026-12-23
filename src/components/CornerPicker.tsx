// בחירת פינה כמו בדף הבית: הקבוצות והפינות הראשיות כאריחים; פינה עם פינות-משנה נפתחת כמו תיקייה.
// הפינות המוסתרות מהקהל – בתיקייה נפרדת בסוף ("מוסתרות מהקהל"). כל פינה מופיעה פעם אחת בדיוק.
// משמש ב"להעלות", "למיון" ובחלון העריכה של פריט.
import { useId, useMemo, useState } from 'react';                         // כלים של React
import type { Corner } from '../lib/types';                               // צורת פינה
import { groupCorners } from '../lib/groups';                             // אותן קבוצות כמו בדף הבית
import { CornerIcon } from './CornerIcon';                                // האימוג'י / התמונה של הפינה

const HIDDEN = '__hidden';                                                // "התיקייה" של המוסתרות (לא פינה אמיתית)
export const HIDDEN_TITLE = 'מוסתרות מהקהל';                               // השם שלה במסך

export interface CornerTree {                                             // הפינות מסודרות לעץ, פעם אחת לכל רשימה
  byId: Map<string, Corner>;                                              // פינה לפי מזהה
  kids: (id: string) => Corner[];                                         // מה יש בתוך תיקייה (פינה או המוסתרות)
  path: (id: string) => Corner[];                                         // השביל מהשורש עד הפינה
  hidden: (id: string) => boolean;                                        // האם הפינה (או אחת מעליה) מוסתרת מהקהל
  publicTop: Corner[];                                                    // הפינות הראשיות הגלויות (כמו בדף הבית)
}

export function buildTree(all: Corner[]): CornerTree {                    // בונים את העץ מרשימת הפינות
  const byId = new Map<string, Corner>();                                 // כל מזהה פעם אחת (גם אם הגיע פעמיים)
  for (const c of all) if (!byId.has(c.id)) byId.set(c.id, c);
  const list = [...byId.values()];                                        // הרשימה בלי כפילויות, לפי הסדר שהגיע
  const parentOf = (c: Corner) => (c.parent_id && c.parent_id !== c.id && byId.has(c.parent_id) ? byId.get(c.parent_id)! : null); // אב שלא קיים = פינה ראשית
  const path = (id: string) => {                                          // השביל, עם הגנה מלולאה
    const out: Corner[] = []; const seen = new Set<string>();             // מה כבר עברנו
    for (let c = byId.get(id) ?? null; c && !seen.has(c.id); c = parentOf(c)) { seen.add(c.id); out.unshift(c); } // עולים עד השורש
    return out;
  };
  const hidden = (id: string) => path(id).some((c) => c.is_public === false); // מוסתרת בעצמה או בתוך מוסתרת
  const kids = (id: string) => {                                          // התוכן של תיקייה
    if (id === HIDDEN) return list.filter((c) => {                        // המוסתרות: כל פינה מוסתרת שהאב שלה גלוי (או שאין לה אב)
      const p = parentOf(c);                                              // האב
      return c.is_public === false && (!p || !hidden(p.id));              // השורש של ענף מוסתר
    });
    const inHidden = hidden(id);                                          // תיקייה בתוך המוסתרות – מראים הכול
    return list.filter((c) => parentOf(c)?.id === id && c.id !== id && (inHidden || c.is_public !== false)); // ילדים ישירים (גלויים, או כולם בתוך מוסתרת)
  };
  const publicTop = list.filter((c) => !parentOf(c) && c.is_public !== false); // ראשיות וגלויות
  return { byId, kids, path, hidden, publicTop };
}

export function cornerPath(tree: CornerTree, id: string): string {        // "מתכונים ← חלבי"
  return tree.path(id).map((c) => c.title).join(' ← ');
}

interface Props {
  label: string;                                                          // הכותרת ("לאיזו פינה?")
  corners: Corner[] | undefined;                                          // כל הפינות (צוות רואה גם מוסתרות)
  value: string;                                                          // הפינה שנבחרה ('' = אין)
  onChange: (id: string) => void;                                         // בחרו פינה
  none?: string;                                                          // אפשרות "בלי פינה" (בעריכה)
  exclude?: string[];                                                     // פינות שכבר נבחרו (בהוספת פינה)
  onCancel?: () => void;                                                  // כפתור ביטול (בהוספת פינה)
}

export function CornerPicker({ label, corners, value, onChange, none, exclude = [], onCancel }: Props) {
  const tree = useMemo(() => buildTree(corners ?? []), [corners]);        // העץ – פעם אחת לכל רשימה
  const labelId = useId();                                                // מחבר את הכותרת לקבוצה (לקורא מסך)
  const [open, setOpen] = useState(false);                                // מחליפים פינה (רשימה פתוחה גם כשיש בחירה)
  const [stack, setStack] = useState<string[]>([]);                       // התיקיות שנכנסו אליהן (השביל)
  const browsing = open || !value;                                        // מראים את האריחים?
  const here = stack[stack.length - 1];                                   // התיקייה הנוכחית (ריק = הרמה הראשונה)
  const sel = value ? tree.byId.get(value) : undefined;                   // הפינה שנבחרה

  function choose(id: string) { onChange(id); setOpen(false); setStack([]); } // בחירה → סוגרים ומראים את השביל
  function change() {                                                     // "להחליף": נפתח בתיקייה של הבחירה הנוכחית
    const p = value ? tree.path(value).slice(0, -1).map((c) => c.id) : []; // התיקיות שמעל הפינה
    setStack(value && tree.hidden(value) ? [HIDDEN, ...p.filter((id) => tree.hidden(id))] : p); // מוסתרת – דרך תיקיית המוסתרות
    setOpen(true);
  }

  const tile = (c: Corner, sub?: string) => {                             // אריח של פינה
    const n = tree.kids(c.id).length;                                     // כמה פינות-משנה
    const off = exclude.includes(c.id);                                   // כבר נבחרה
    if (off && !n) return null;                                           // פינה בלי משנה שכבר נבחרה – לא מראים
    return (
      <button key={c.id} type="button" className={`corner cp-tile${n ? ' cp-folder' : ''}${c.id === value ? ' on' : ''}`} // אריח (תיקייה מסומנת)
        aria-label={c.title} aria-current={c.id === value || undefined}  // השם בלבד (בלי המספר) – ברור ויציב
        onClick={() => (n ? setStack((s) => [...s, c.id]) : choose(c.id))}> {/* תיקייה → נכנסים; אחרת → נבחרת */}
        <CornerIcon c={c} />                                              {/* האימוג'י של הפינה */}
        <span>{c.title}</span>                                            {/* שם הפינה */}
        {sub && <small className="cp-sub">{sub}</small>}                  {/* בתוך איזו פינה (בתיקיית המוסתרות) */}
        {n > 0 && <small className="cp-sub" aria-hidden>📂 {n} בפנים</small>} {/* סימן שזו תיקייה */}
      </button>
    );
  };

  function level() {                                                      // מה מוצג עכשיו
    if (!corners) return <p className="note">טוען פינות…</p>;             // עוד לא נטען
    if (!here) {                                                          // הרמה הראשונה: כמו בדף הבית
      const hid = tree.kids(HIDDEN);                                      // המוסתרות
      return <>
        {none && <div className="corners"><button type="button" className={`corner cp-tile${!value ? ' on' : ''}`} onClick={() => choose('')}>{none}</button></div>} {/* "בלי פינה" */}
        {groupCorners(tree.publicTop).filter((g) => g.list.length).map((g) => ( // כל קבוצה עם הכותרת שלה
          <section key={g.name} aria-label={g.name}>
            <h3 className="cp-head">{g.name}</h3>                          {/* כותרת הקבוצה */}
            <div className="corners">{g.list.map((c) => tile(c))}</div>   {/* האריחים */}
          </section>
        ))}
        {hid.length > 0 && <section aria-label={HIDDEN_TITLE}>           {/* תיקייה אחרונה: מוסתרות */}
          <h3 className="cp-head">רק לצוות</h3>
          <div className="corners">
            <button type="button" className="corner cp-tile cp-folder cp-hid" aria-label={HIDDEN_TITLE} onClick={() => setStack([HIDDEN])}> {/* נכנסים לתיקיית המוסתרות */}
              <span className="ico" aria-hidden>🔒</span><span>{HIDDEN_TITLE}</span>
              <small className="cp-sub" aria-hidden>📂 {hid.length} בפנים</small>
            </button>
          </div>
        </section>}
      </>;
    }
    const folder = here === HIDDEN ? null : tree.byId.get(here);          // התיקייה (פינה), או המוסתרות
    const list = tree.kids(here);                                         // מה בפנים
    return <section aria-label={folder ? folder.title : HIDDEN_TITLE}>
      <div className="cp-bar">
        <button type="button" className="btn ghost small" onClick={() => setStack((s) => s.slice(0, -1))}>→ חזרה</button> {/* רמה אחת למעלה */}
        <h3 className="cp-head">{folder && tree.hidden(folder.id) ? '🔒 ' : ''}{folder ? cornerPath(tree, folder.id) : `🔒 ${HIDDEN_TITLE}`}</h3> {/* איפה אנחנו (מוסתרת – עם מנעול) */}
      </div>
      <div className="corners">
        {folder && !exclude.includes(folder.id) && <button type="button" className={`corner cp-tile cp-self${folder.id === value ? ' on' : ''}`} onClick={() => choose(folder.id)}> {/* הפינה עצמה */}
          <span>לבחור את "{folder.title}" עצמה</span>
        </button>}
        {list.map((c) => {                                                // פינות המשנה
          const p = tree.path(c.id);                                      // בתיקיית המוסתרות: בתוך איזו פינה
          return tile(c, here === HIDDEN && p.length > 1 ? `בתוך ${p.slice(0, -1).map((x) => x.title).join(' ← ')}` : undefined);
        })}
      </div>
    </section>;
  }

  return (
    <div className="field cp" role="group" aria-labelledby={labelId} data-value={value}> {/* הערך – גם לבדיקות */}
      <span id={labelId}>{label}</span>                                    {/* הכותרת */}
      {sel && !browsing && (                                              // יש בחירה: השביל וכפתור החלפה
        <div className="cp-sel">
          <span className="cp-path"><CornerIcon c={sel} /><b>{cornerPath(tree, sel.id)}</b> {/* "מתכונים ← חלבי" */}
            {tree.hidden(sel.id) && <small className="cp-sub">🔒 {HIDDEN_TITLE}</small>}</span> {/* מסומנת אם מוסתרת */}
          <button type="button" className="btn small" onClick={change}>להחליף</button> {/* פותח שוב את האריחים */}
        </div>
      )}
      {browsing && <div className="cp-box">
        {level()}                                                         {/* האריחים */}
        {(open || onCancel) && <button type="button" className="link" onClick={() => { setOpen(false); setStack([]); onCancel?.(); }}>ביטול</button>} {/* בלי לשנות */}
      </div>}
    </div>
  );
}
