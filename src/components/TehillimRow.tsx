// "פרק תהילים" בתוך "היום שלי": לוחצים → הדפים של הפרק של היום מוכנים כאן, ומשם ישר לסטטוס (כמו הבוקר טוב).
import { useEffect, useState } from 'react';                     // כלים של React
import { gem, loadTeh, markTehSent, tehPages, todayYmd, todaysChapters, type Teh } from '../lib/tehillim';
import { STUDIO_URL } from './Menu';                              // ההגדרות עצמן – בסטודיו

const LOGO = `${import.meta.env.BASE_URL}logo.png`;              // הלוגו המקורי של נחמי
const toFile = (c: HTMLCanvasElement, name: string) => new Promise<File>((res, rej) => c.toBlob((b) => (b ? res(new File([b], name, { type: 'image/jpeg' })) : rej(new Error('הדף לא נוצר'))), 'image/jpeg', 0.93));

export function TehillimRow({ ok }: { ok: React.ReactNode }) {
  const [t, setT] = useState<Teh | null | undefined>(undefined);  // ההגדרות (undefined = עוד נטען, null = לא הוגדר)
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[] | null>(null), [urls, setUrls] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null), [sent, setSent] = useState(false);
  useEffect(() => { loadTeh().then((x) => { setT(x); setSent(x?.sent === todayYmd()); }, () => setT(null)); }, []);
  const chs = t ? todaysChapters(t) : [];
  useEffect(() => {                                               // נפתח → מכינים את הדפים (פעם אחת)
    if (!open || !t || files || !chs.length) return;
    let alive = true;
    (async () => {
      try {
        const cv = (await Promise.all(chs.map((n) => tehPages(t, n, LOGO)))).flat();
        const fs = await Promise.all(cv.map((c, i) => toFile(c, `תהילים_${chs.join('-')}_${i + 1}.jpg`)));
        if (!alive) return; setFiles(fs); setUrls(fs.map((f) => URL.createObjectURL(f)));
      } catch { if (alive) setErr(navigator.onLine === false ? 'אין אינטרנט. בפעם הראשונה צריך אינטרנט כדי להוריד את הפרק' : 'לא הצלחתי להכין את הפרק. סוגרים ופותחים שוב'); }
    })();
    return () => { alive = false; };
  }, [open, t, files, chs.join()]);                               // eslint-disable-line react-hooks/exhaustive-deps

  if (t === null) return <a className="row" href={`${STUDIO_URL}#daily`}><span className="r-text"><b>פרק תהילים</b><small>להגדרה בסטודיו</small></span></a>; // עוד לא הוגדר
  const label = t ? (chs.length ? 'פרק ' + chs.map(gem).join(' + ') : 'היום אין פרק') : 'טוען…';
  async function share() {                                        // שתי לחיצות: הדפים מוכנים כבר, זו הלחיצה שפותחת את השיתוף
    if (!files || !t) return;
    if (navigator.canShare?.({ files })) {
      try { await navigator.share({ files }); } catch { return; } // ביטלה – לא שגיאה
    } else {                                                      // מחשב: שומרים את הדפים
      files.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }, i * 400));
    }
    try { await markTehSent(t); } catch { /* הסימון לא קריטי */ }
    setSent(true);
  }
  return (
    <div>
      <button className="row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="r-text"><b>📖 תהילים · {label}</b><small>{sent ? ok : chs.length ? 'לוחצים לשיתוף לסטטוס' : ''}</small></span>
      </button>
      {open && !!chs.length && <div className="share-status">
        {err ? <p className="err" role="alert">{err}</p> : !files ? <p className="small">מכין את הדפים…</p> : <>
          <div className="teh-pages">{urls.map((u, i) => <img key={u} src={u} alt={`עמוד ${i + 1} מתוך ${urls.length}`} />)}</div>
          <button className="btn wide" onClick={share}>📲 לשתף לסטטוס{files.length > 1 ? ` (${files.length} דפים)` : ''}</button>
        </>}
        <a className="small" href={`${STUDIO_URL}#daily`}>שינוי עיצוב או פרק – בסטודיו</a>
      </div>}
    </div>
  );
}
