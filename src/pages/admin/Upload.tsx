// "להעלות": בוחרים קובץ, בוחרים פינה, וזהו. נחמי – מתפרסם מיד (או נשמר בספרייה). עורך – נשלח לנחמי לאישור.
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { useAuth } from '../../lib/auth';                                  // מי מעלה
import { useCached } from '../../lib/cache';                               // הפינות
import { getCorners } from '../../lib/api';
import { driveToken, prepareDrive, trashFile, uploadToDrive } from '../../lib/drive'; // העלאה לדרייב
import { createItem, INBOX_FOLDER, PENDING_FOLDER, titleTaken } from '../../lib/admin'; // יצירת פריט במסד + התיקיות הפרטיות
import type { ItemKind } from '../../lib/types';

export default function Upload() {
  return <StaffOnly><UploadInner /></StaffOnly>;
}

function UploadInner() {
  const { role } = useAuth();                                              // נחמי או עורך
  const corners = useCached('corners', getCorners);
  const [file, setFile] = useState<File | null>(null);                     // הקובץ שנבחר
  const [title, setTitle] = useState('');                                  // שם
  const [corner, setCorner] = useState('');                                // פינה
  const [until, setUntil] = useState('');                                  // עד תאריך (לפרסום בתשלום)
  const [body, setBody] = useState('');                                    // טקסט (למתכון/הסבר)
  const [pct, setPct] = useState<number | null>(null);                     // אחוזי העלאה
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => { prepareDrive(); }, []);                                // טוענים את Google מראש (שהחלון ייפתח מיד בלחיצה)

  const options = useMemo(() => {                                          // רשימת פינות: ראשיות ומתחתן פינות-משנה
    const all = corners.data ?? [];
    return all.filter((c) => !c.parent_id).flatMap((p) => [p, ...all.filter((c) => c.parent_id === p.id)]);
  }, [corners.data]);

  function pick(f?: File) {                                                // בחירת קובץ
    if (!f) return;
    setFile(f); setDone(null); setMsg(null);
    if (!title) setTitle(f.name.replace(/\.[^.]{1,5}$/, '').replace(/[_-]+/g, ' ')); // שם התחלתי מהקובץ
  }

  async function go(publish: boolean) {                                    // העלאה (publish = לפרסם מיד)
    if (!file || !title.trim() || !corner) { setMsg('צריך קובץ, שם ופינה'); return; }
    const ready = driveToken();                                            // חלון Google נפתח מיד, עוד בתוך הלחיצה
    ready.catch(() => {});                                                 // (השגיאה מטופלת למטה)
    const c = corners.data!.find((x) => x.id === corner)!;                 // הפינה שנבחרה
    const parent = corners.data!.find((x) => x.id === c.parent_id);        // והפינה-האם שלה
    const cornerDir = c.drive_folder_id ?? parent?.drive_folder_id ?? null; // התיקייה הגלויה של הפינה
    const now = role === 'admin' && publish;                               // מתפרסם עכשיו?
    if (now && !cornerDir) { setMsg('לפינה הזו אין תיקייה בדרייב, אז הקהל לא יוכל לראות. בחרי "רק לשמור בספרייה" או פינה אחרת'); return; }
    const folder = now ? cornerDir! : role === 'admin' ? INBOX_FOLDER : PENDING_FOLDER; // גלוי רק מה שמתפרסם; השאר – בספרייה הפרטית
    const kind: ItemKind = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : 'file'; // סוג
    setMsg(null); setPct(0);
    let upId: string | null = null;                                        // הקובץ שעלה (אם המסד ייכשל – לפח)
    try {
      if (await titleTaken(title, corner)) throw new Error('כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם'); // לפני ההעלאה – לא אחרי
      await ready;                                                         // אישור Google
      const ext = file.name.match(/\.[^.]{1,5}$/)?.[0] ?? '';              // הסיומת המקורית (.mp4)
      const up = await uploadToDrive(file, title.trim() + ext, folder, setPct); // לדרייב, עם התקדמות
      upId = up.id;
      await createItem({                                                   // ולמסד (תאריך הפרסום נקבע במסד)
        title: title.trim(), corner_id: corner, kind, drive_file_id: up.id, mime: up.mimeType, size_bytes: Number(up.size) || file.size,
        body: body.trim() || null, source: 'upload', expires_at: until ? new Date(until + 'T23:59:00').toISOString() : null,
        status: role === 'admin' ? (publish ? 'published' : 'draft') : 'pending_review', // נחמי מחליטה; עורך → לאישור
        published_to: now ? ['community'] : [],
      });
      upId = null;                                                         // נשמר – הקובץ נשאר
      setDone(role === 'admin' ? (publish ? 'עלה לקהילה ✓' : 'נשמר בספרייה ✓') : 'נשלח לנחמי לאישור ✓');
      setFile(null); setTitle(''); setBody(''); setUntil('');              // מוכן לקובץ הבא
    } catch (e) {
      setMsg((e as Error).message);
      if (upId) trashFile(upId).catch(() => {});                           // עלה לדרייב אבל לא נשמר → לפח (שלא יישאר יתום)
    }
    finally { setPct(null); }
  }

  return (
    <>
      <TopBar title={role === 'admin' ? 'להעלות' : 'להעלות לאישור של נחמי'} />
      <main className="page">
        {done && <p className="pill ok" role="status">{done}</p>}           {/* "עלה" מוכרז לקורא מסך */}
        <label className="field photo">הקובץ
          {file ? <span className="drop">📎 {file.name} · {(file.size / 1048576).toFixed(1)}MB</span> : <span className="drop">⬆️ לבחירת סרטון / תמונה</span>}
          <input type="file" accept="video/*,image/*,application/pdf" onChange={(e) => pick(e.target.files?.[0])} /></label>
        <label className="field">שם<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
        <label className="field">לאיזו פינה?
          <select value={corner} onChange={(e) => setCorner(e.target.value)}>
            <option value="">בחרו פינה…</option>
            {options.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.icon ?? ''} {c.title}</option>)}
          </select></label>
        <label className="field">טקסט (לא חובה)<textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="מתכון, הסבר, פרטי קשר…" maxLength={5000} /></label>
        <label className="field">פרסום בתשלום? עד מתי להציג (לא חובה)<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        {corners.error && <p className="err" role="alert">לא הצלחנו לטעון את רשימת הפינות. בדקו שיש אינטרנט ונסו שוב</p>}
        {pct !== null && <div className="progress" role="progressbar" aria-label="העלאה" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}><i style={{ width: `${Math.round(pct * 100)}%` }} /><span>{Math.round(pct * 100)}%</span></div>} {/* פס התקדמות שקורא מסך מבין */}
        {msg && <p className="err" role="alert">{msg}</p>}               {/* שגיאה מוכרזת */}
        {role === 'admin' ? (
          <div className="two">
            <button className="btn" disabled={pct !== null} onClick={() => go(true)}>לפרסם בקהילה</button>
            <button className="btn ghost" disabled={pct !== null} onClick={() => go(false)}>רק לשמור בספרייה</button>
          </div>
        ) : <button className="btn wide" disabled={pct !== null} onClick={() => go(false)}>לשלוח לנחמי לאישור</button>}
      </main>
    </>
  );
}
