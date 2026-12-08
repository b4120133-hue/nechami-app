// "להעלות": בוחרים קובץ, בוחרים פינה, וזהו. נחמי – מתפרסם מיד (או נשמר בספרייה). עורך – נשלח לנחמי לאישור.
// הקובץ עולה לאחסון של האפליקציה (Supabase) – בלי דרייב ובלי חלון של גוגל.
import { useMemo, useState } from 'react';                                 // כלים של React
import { TopBar } from '../../components/TopBar';                          // הפס העליון
import { StaffOnly } from '../../components/StaffOnly';                    // רק צוות
import { useAuth } from '../../lib/auth';                                  // מי מעלה
import { useCached } from '../../lib/cache';                               // הפינות
import { getCorners } from '../../lib/api';
import { makeThumb, removeMedia, uploadMedia, uploadThumb } from '../../lib/storage'; // העלאה לאחסון + תמונה ממוזערת
import { createItem, titleTaken } from '../../lib/admin';                 // יצירת פריט במסד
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
    if (file.size > 50 * 1048576) { setMsg('הקובץ גדול מדי (עד 50MB). מקצרים או מכווצים את הסרטון ומנסים שוב'); return; } // התקרה של האחסון
    const now = role === 'admin' && publish;                               // מתפרסם עכשיו?
    const kind: ItemKind = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : 'file'; // סוג
    setMsg(null); setPct(0);
    let upPath: string | null = null;                                      // הקובץ שעלה (אם המסד ייכשל – נמחק)
    try {
      if (await titleTaken(title, corner)) throw new Error('כבר יש פריט בשם הזה בפינה הזו. משנים קצת את השם'); // לפני ההעלאה – לא אחרי
      const thumb = makeThumb(file);                                       // תמונה ממוזערת – במקביל להעלאה
      upPath = await uploadMedia(file, (p) => setPct(p * 0.95));          // לאחסון, עם התקדמות (5% אחרונים – שמירה)
      const t = await thumb;                                               // התמונה הממוזערת מוכנה?
      const thumbPath = t ? await uploadThumb(t) : null;                   // שומרים אותה (אם לא הצליח – בלי תמונה)
      await createItem({                                                   // ולמסד (תאריך הפרסום נקבע במסד)
        title: title.trim(), corner_id: corner, kind, storage_path: upPath, thumb_path: thumbPath, mime: file.type || null, size_bytes: file.size,
        body: body.trim() || null, source: 'upload', expires_at: until ? new Date(until + 'T23:59:00').toISOString() : null,
        status: role === 'admin' ? (publish ? 'published' : 'draft') : 'pending_review', // נחמי מחליטה; עורך → לאישור
        published_to: now ? ['community'] : [],
      });
      upPath = null;                                                       // נשמר – הקובץ נשאר
      setDone(role === 'admin' ? (publish ? 'עלה לקהילה ✓' : 'נשמר בספרייה ✓') : 'נשלח לנחמי לאישור ✓');
      setFile(null); setTitle(''); setBody(''); setUntil('');              // מוכן לקובץ הבא
    } catch (e) {
      setMsg((e as Error).message);
      if (upPath) removeMedia(upPath).catch(() => {});                     // עלה אבל לא נשמר → נמחק (שלא יישאר יתום)
    }
    finally { setPct(null); }
  }

  return (
    <>
      <TopBar title={role === 'admin' ? 'להעלות' : 'להעלות לאישור של נחמי'} />
      <main className="page">
        {done && <p className="pill ok" role="status">{done}</p>}           {/* "עלה" מוכרז לקורא מסך */}
        <label className="field photo">הקובץ
          {file ? <span className="drop">📎 {file.name} · {(file.size / 1048576).toFixed(1)}MB</span> : <span className="drop">⬆️ לבחירת סרטון / תמונה / PDF (עד 50MB)</span>}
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
