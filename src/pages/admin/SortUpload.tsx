// "להעלות סרטונים למיון" (יודי): בוחרים הרבה סרטונים בבת אחת. כל אחד עולה, ונחמי ממיינת אותם ב"למיון".
// מה שכבר הועלה פעם (אותו קובץ בדיוק) – מדלגים עליו, כך ששום סרטון לא נכנס פעמיים.
import { useState } from 'react';                                          // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { alreadyUp, upForSort } from '../../lib/sort';                     // העלאה למיון

type Row = { name: string; state: 'wait' | 'up' | 'ok' | 'dup' | 'big' | 'err'; pct: number; err?: string }; // מצב כל קובץ
const LABEL: Record<Row['state'], string> = { wait: 'מחכה', up: 'עולה…', ok: '✓ עלה. אפשר למחוק אצלך', dup: '↩️ כבר הועלה בעבר – דילגנו', big: '⚠️ גדול מ-50MB – לא עלה', err: '⚠️ לא עלה' };

export default function SortUpload() { return <StaffOnly><Inner /></StaffOnly>; }

function Inner() {
  const [rows, setRows] = useState<Row[]>([]);                             // הקבצים והמצב שלהם
  const [busy, setBusy] = useState(false);                                 // מעלה עכשיו
  const set = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x))); // עדכון שורה אחת

  async function go(list: FileList | null) {                               // נבחרו קבצים → מעלים אחד-אחד
    const files = [...(list ?? [])]; if (!files.length) return;
    setRows(files.map((f) => ({ name: f.name, state: 'wait', pct: 0 }))); setBusy(true);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.size > 50 * 1048576) { set(i, { state: 'big' }); continue; }  // התקרה של האחסון
      try {
        if (await alreadyUp(f.size)) { set(i, { state: 'dup' }); continue; } // כבר עלה – לא שוב
        set(i, { state: 'up' });
        await upForSort(f, (p) => set(i, { pct: p }));
        set(i, { state: 'ok', pct: 1 });
      } catch (e) { set(i, { state: 'err', err: (e as Error).message }); }
    }
    setBusy(false);
  }

  const done = rows.filter((r) => r.state === 'ok').length, dup = rows.filter((r) => r.state === 'dup').length; // סיכום
  return (
    <>
      <TopBar title="📤 סרטונים למיון" />
      <main className="page">
        <p className="note">בוחרים כמה סרטונים שרוצים, בבת אחת. הם עולים לאפליקציה, ונחמי ממיינת אותם: לפינה או לזבל. סרטון שכבר עלה פעם – לא יעלה שוב.</p>
        <label className={'btn wide' + (busy ? ' off' : '')}>{busy ? 'מעלה… לא לסגור את המסך' : '⬆️ לבחור סרטונים'}
          <input className="sr-only" type="file" accept="video/*" multiple disabled={busy} onChange={(e) => { go(e.target.files); e.target.value = ''; }} /></label>
        {!!rows.length && !busy && <p className="pill ok" role="status">הסתיים ✓ עלו {done}{dup ? `, ${dup} כבר היו` : ''}. מה שעלה – אפשר למחוק אצלך מהמחשב או מהטלפון.</p>}
        <ul className="sort-up" aria-live="polite">
          {rows.map((r, i) => (
            <li key={i}><b>{r.name}</b><span className={r.state === 'ok' ? 'ok' : r.state === 'err' || r.state === 'big' ? 'err' : ''}>{r.state === 'up' ? `עולה… ${Math.round(r.pct * 100)}%` : LABEL[r.state]}{r.err ? ` (${r.err})` : ''}</span></li>
          ))}
        </ul>
      </main>
    </>
  );
}
