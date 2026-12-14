// "⬇️ לשמור בטלפון" – רק להנהלה (בקשת נחמי, 14.12). הקהל והעורכים לא מקבלים את הכפתור; המסכים מציגים אותו רק למנהלת.
// אנדרואיד ומחשב: לחיצה אחת, והקובץ בהורדות ובגלריה (בחלון השיתוף של אנדרואיד אין "שמירה").
// אייפון: שתי לחיצות. הוא פותח "שמירת סרטון" רק מיד אחרי לחיצה, וההורדה לוקחת זמן. אז: לחיצה 1 מורידה, לחיצה 2 שומרת.
import { useState } from 'react';                                          // מצב הכפתור
import { isIos } from '../lib/push';                                       // אייפון?
import { downloadMedia } from '../lib/storage';                            // הורדה מהאחסון שלנו (קישור חתום)
import type { Item } from '../lib/types';                                  // תיאור פריט

export function SaveToPhone({ item, small }: { item: Item; small?: boolean }) {
  const [pct, setPct] = useState<number | null>(null);                     // אחוזי הורדה (null = לא בהורדה)
  const [file, setFile] = useState<File | null>(null);                     // הקובץ המוכן
  const [saved, setSaved] = useState(false);                               // נשמר (אנדרואיד / מחשב)
  const [err, setErr] = useState<string | null>(null);                     // שגיאה
  if (!item.storage_path || !(item.kind === 'video' || item.kind === 'image')) return null; // אין קובץ אצלנו → אין כפתור

  async function prepare() {                                               // לחיצה 1: מורידים
    setErr(null); setSaved(false); setPct(0);
    try {
      const blob = await downloadMedia(item.storage_path!, setPct);        // מהאחסון, עם אחוזים
      const ext = item.kind === 'video' ? 'mp4' : (blob.type.split('/')[1] || 'jpg'); // סיומת
      const f = new File([blob], `${item.title.replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'נחמי'}.${ext}`, { type: blob.type }); // שם קריא
      if (isIos()) setFile(f); else { toDisk(f); setSaved(true); }         // אייפון: עוד לחיצה. השאר: כבר נשמר
    } catch (e) { setErr((e as Error).message); }
    setPct(null);
  }
  function toDisk(f: File) {                                               // הורדה רגילה (תיקיית ההורדות / הגלריה)
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);                // מנקים אחרי דקה
  }
  async function save() {                                                  // לחיצה 2: שומרים
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {                         // טלפון: חלון השיתוף ← "שמירת סרטון / תמונה"
      try { await navigator.share({ files: [file] }); } catch { /* ביטלה – לא שגיאה */ }
    } else toDisk(file);                                                   // אייפון ישן בלי שיתוף קבצים
  }
  if (small) return <>                                                     {/* הכפתור הקטן שמתחת לסרטון בפינה */}
    {file ? <button className="up" onClick={save}>📥 לשמור עכשיו</button>
      : <button disabled={pct !== null} onClick={prepare} aria-label={`לשמור בטלפון: ${item.title}`}>{pct !== null ? `${Math.round(pct * 100)}%` : saved ? 'נשמר ✓' : '⬇️ לטלפון'}</button>}
    {err && <p className="err" role="alert">{err}</p>}
  </>;
  return (
    <div style={{ marginTop: 12 }}>
      {file ? <button className="btn ghost wide" onClick={save}>📥 לשמור עכשיו</button>
        : <button className="btn ghost wide" disabled={pct !== null} onClick={prepare}>
            {pct !== null ? `מוריד… ${Math.round(pct * 100)}%` : '⬇️ לשמור בטלפון'}</button>}
      {saved && <p className="pill ok" role="status">נשמר ✓ הסרטון בגלריה או בהורדות</p>}
      {err && <p className="err" role="alert">{err}</p>}                   {/* שגיאה מוכרזת */}
    </div>
  );
}
