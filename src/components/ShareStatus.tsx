// כפתור "לשתף לסטטוס": מוריד את הסרטון (מהאחסון שלנו, או מהדרייב לפריט ישן) ופותח את חלון השיתוף של הטלפון (שם בוחרים וואטסאפ → הסטטוס שלי).
// לוואטסאפ אין חיבור רשמי לסטטוס, אז זו הדרך הכי קצרה: שתי לחיצות.
// למה שתי לחיצות? אייפון מאפשר לפתוח שיתוף רק מיד אחרי לחיצה – וההורדה לוקחת זמן. אז: לחיצה 1 מכינה, לחיצה 2 משתפת.
import { useState } from 'react';                                          // כלים של React
import { downloadFromDrive } from '../lib/drive';                          // הורדה מהדרייב (פריט ישן)
import { downloadMedia } from '../lib/storage';                            // הורדה מהאחסון שלנו
import { markShared } from '../lib/shared';                                 // "שותף היום"
import type { Item } from '../lib/types';                       // תיאור פריט
import { shownTitle } from '../lib/media';                                // השם בלי הסימון הפנימי

export function ShareStatus({ item, onShared, group }: { item: Item; onShared?: () => void; group?: boolean }) { // group = גם כפתור "לשלוח לקבוצה"
  const [file, setFile] = useState<File | null>(null);                     // הקובץ המוכן לשיתוף
  const [pct, setPct] = useState<number | null>(null);                     // אחוזי הורדה (null = לא בהורדה)
  const [err, setErr] = useState<string | null>(null);                     // שגיאה
  if ((!item.drive_file_id && !item.storage_path) || !['video', 'image'].includes(item.kind)) return null; // רק לסרטונים ותמונות שיש להם קובץ

  async function prepare() {                                               // לחיצה 1: מורידים
    setErr(null); setPct(0);
    try {
      const blob = item.storage_path ? await downloadMedia(item.storage_path, setPct) // מהאחסון שלנו, עם אחוזים
        : await downloadFromDrive(item.drive_file_id!, setPct);            // פריט ישן: מהדרייב
      const ext = item.kind === 'video' ? 'mp4' : (blob.type.split('/')[1] || 'jpg'); // סיומת לקובץ
      setFile(new File([blob], `${shownTitle(item.title)}.${ext}`.replace(/[\\/:*?"<>|]/g, ''), { type: blob.type })); // קובץ עם שם יפה
    } catch (e) { setErr((e as Error).message); }
    finally { setPct(null); }
  }

  async function share(toGroup = false) {                                  // לחיצה 2: חלון השיתוף (לסטטוס, או לקבוצה עם כיתוב)
    if (!file) return;
    const text = toGroup ? [shownTitle(item.title), item.body].filter(Boolean).join('\n\n') : undefined; // לקבוצה: השם והטקסט ככיתוב
    if (navigator.canShare?.({ files: [file] })) {                         // טלפון שתומך בשיתוף קבצים
      try {
        await navigator.share(text ? { files: [file], text } : { files: [file] }); // פותח את חלון השיתוף
        if (!toGroup) { markShared(item.id); onShared?.(); }               // "שותף היום" – רק לסטטוס
      } catch { /* ביטלה – לא שגיאה */ }
    } else {                                                               // מחשב: פשוט שומרים את הקובץ
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);               // מנקים מהזיכרון אחרי חצי דקה
    }
  }

  return (
    <div className="share-status">
      {file ? <>
                <button className="btn wide" onClick={() => share()}>לשתף עכשיו לסטטוס</button>               {/* לסטטוס */}
                {group && <button className="btn wide" onClick={() => share(true)}>לשלוח עכשיו לקבוצה</button>} {/* לקבוצה, עם כיתוב */}
              </>
            : <button className="btn ghost wide" onClick={prepare} disabled={pct !== null}>
                {pct === null ? (group ? 'לשתף בוואטסאפ (סטטוס או קבוצה)' : 'לשתף לסטטוס') : `מוריד… ${Math.round(pct * 100)}%`}</button>}
      {file && <p className="small note" role="status">{group ? 'בחלון שנפתח: וואטסאפ ← "הסטטוס שלי" או הקבוצה הרצויה' : 'בחלון שנפתח: וואטסאפ ← הסטטוס שלי'}</p>} {/* "מוכן" מוכרז */}
      {err && <p className="err" role="alert">{err}</p>}                 {/* שגיאה מוכרזת */}
    </div>
  );
}
