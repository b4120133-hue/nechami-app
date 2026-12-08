// "⬇️ לשמור בטלפון" – רק לפריט שנחמי התירה להוריד (allow_download). בלי היתר – הכפתור לא קיים בכלל.
// למה שתי לחיצות? אייפון מאפשר לפתוח שיתוף ("שמירת סרטון") רק מיד אחרי לחיצה – וההורדה לוקחת זמן. אז: לחיצה 1 מורידה, לחיצה 2 שומרת.
import { useState } from 'react';                                          // מצב הכפתור
import { downloadMedia } from '../lib/storage';                            // הורדה מהאחסון שלנו (קישור חתום)
import type { Item } from '../lib/types';                                  // תיאור פריט

export function SaveToPhone({ item }: { item: Item }) {
  const [pct, setPct] = useState<number | null>(null);                     // אחוזי הורדה (null = לא בהורדה)
  const [file, setFile] = useState<File | null>(null);                     // הקובץ המוכן
  const [err, setErr] = useState<string | null>(null);                     // שגיאה
  if (!item.allow_download || !item.storage_path || !(item.kind === 'video' || item.kind === 'image')) return null; // אין היתר → אין כפתור

  async function prepare() {                                               // לחיצה 1: מורידים
    setErr(null); setPct(0);
    try {
      const blob = await downloadMedia(item.storage_path!, setPct);        // מהאחסון, עם אחוזים
      const ext = item.kind === 'video' ? 'mp4' : (blob.type.split('/')[1] || 'jpg'); // סיומת
      setFile(new File([blob], `${item.title.replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'נחמי'}.${ext}`, { type: blob.type })); // שם קריא
    } catch (e) { setErr((e as Error).message); }
    setPct(null);
  }
  async function save() {                                                  // לחיצה 2: שומרים
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {                         // טלפון: חלון השיתוף ← "שמירת סרטון / תמונה"
      try { await navigator.share({ files: [file] }); } catch { /* ביטלה – לא שגיאה */ }
    } else {                                                               // מחשב: הורדה רגילה לתיקיית ההורדות
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);              // מנקים אחרי דקה
    }
  }
  return (
    <div style={{ marginTop: 12 }}>
      {file ? <button className="btn ghost wide" onClick={save}>📥 לשמור עכשיו</button>
        : <button className="btn ghost wide" disabled={pct !== null} onClick={prepare}>
            {pct !== null ? `מוריד… ${Math.round(pct * 100)}%` : '⬇️ לשמור בטלפון'}</button>}
      {err && <p className="err" role="alert">{err}</p>}                   {/* שגיאה מוכרזת */}
    </div>
  );
}
