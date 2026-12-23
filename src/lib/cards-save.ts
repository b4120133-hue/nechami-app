// שמירת כרטיסים שצוירו בטלפון (מתכון / מחמאה) כפריטי תמונה בפינה. כרטיס 1/2 נשמר אחרון – כך הוא מופיע ראשון בפינה.
import { toBlob } from './cards';
import { makeThumb, removeMedia, uploadMedia, uploadThumb } from './storage'; // אחסון + תמונה ממוזערת
import { createItem, titleTaken } from './admin';                          // המסד
import { drop } from './memory';                                          // לרענן רשימות

export async function saveCards(cards: HTMLCanvasElement[], o: { title: string; corner: string; body: string; publish: boolean; admin: boolean }, onPct?: (p: number) => void) {
  const names = cards.length > 1 ? cards.map((_, i) => `${o.title} (${i + 1}/${cards.length})`) : [o.title]; // שם לכל כרטיס
  for (const n of names) if (await titleTaken(n, o.corner)) throw new Error('כבר יש בפינה הזו פריט בשם הזה (אולי נשמר קודם בספרייה). משנים קצת את השם, או מפרסמים אותו מהספרייה'); // הסבר ברור למה לא עלה
  const now = o.admin && o.publish;                                        // נחמי מפרסמת; עורך → לאישור
  for (let i = cards.length - 1; i >= 0; i--) {                            // מהאחרון לראשון
    const blob = await toBlob(cards[i]), file = new File([blob], `card-${Date.now()}-${i + 1}.jpg`, { type: 'image/jpeg' });
    let path: string | null = null;
    try {
      const thumb = makeThumb(file);                                       // במקביל
      path = await uploadMedia(file, (p) => onPct?.(((cards.length - 1 - i) + p) / cards.length));
      const t = await thumb;
      await createItem({ title: names[i], corner_id: o.corner, kind: 'image', storage_path: path, thumb_path: t ? await uploadThumb(t) : null,
        mime: 'image/jpeg', size_bytes: file.size, body: o.body.trim() || null, source: 'upload',
        status: o.admin ? (now ? 'published' : 'draft') : 'pending_review', published_to: now ? ['community'] : [] });
      path = null;
    } catch (e) { if (path) removeMedia(path).catch(() => {}); throw e; }   // עלה ולא נשמר → לא משאירים קובץ יתום
  }
  drop('lib:'); drop('today');
  return now ? 'עלה לקהילה ✓' : o.admin ? 'נשמר בספרייה ✓' : 'נשלח לנחמי לאישור ✓';
}

export const download = (c: HTMLCanvasElement, name: string) => toBlob(c).then((b) => { // להוריד לטלפון (לסטטוס)
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});
