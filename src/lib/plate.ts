// "להגיש בצלחת": שולחים את תמונת המנה לפונקציית השרת ai-plate (ג'מיני) ומקבלים את אותו אוכל בצלחת יפה (רק צוות מחובר).
import { supabase } from './supabase';                                     // החיבור למסד (עובד גם מהכתובת שלנו – טלפונים כשרים)

async function small(file: File, max = 1280): Promise<string> {            // מקטינים ל-JPG (מהיר יותר) → base64
  const bmp = await createImageBitmap(file);                               // פתיחת התמונה
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));            // יחס הקטנה
  const c = document.createElement('canvas');                              // משטח ציור
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); // הגודל החדש
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);             // מציירים
  const url = c.toDataURL('image/jpeg', 0.88);                             // data:image/jpeg;base64,...
  return url.slice(url.indexOf(',') + 1);                                  // רק ה-base64
}

export async function toPlate(photo: File, note = ''): Promise<File> {     // תמונה → אותה מנה בצלחת
  const data = await small(photo);                                         // התמונה המוקטנת
  const { data: res, error } = await supabase.functions.invoke('ai-plate', { body: { image: { mime: 'image/jpeg', data }, extra: note.trim() } }); // שולחים לשרת
  const pic = (res as { image?: { mime?: string; data?: string } } | null)?.image; // התמונה שחזרה
  if (error || !pic?.data) {                                               // לא הצליח
    const ctx = (error as { context?: Response } | null)?.context;          // התשובה המקורית מהשרת
    const msg = ctx ? String((await ctx.json().catch(() => ({})))?.error ?? '') : String((res as { error?: string } | null)?.error ?? ''); // מה קרה
    if (/staff only/.test(msg)) throw new Error('רק הצוות יכול להשתמש בצלחת');            // לא צוות
    if (/no key/.test(msg)) throw new Error('הצלחת עוד לא מחוברת. שכי מחבר אותה');       // אין מפתח
    if (/quota|billing|RESOURCE|429/i.test(msg)) throw new Error('הצלחת לא זמינה כרגע (תשלום/מכסה). מנסים שוב מאוחר יותר'); // חיוב
    throw new Error('הצלחת לא יצאה הפעם. מנסים שוב בעוד דקה');             // כל השאר
  }
  const bin = Uint8Array.from(atob(pic.data), (ch) => ch.charCodeAt(0));   // לבינארי
  return new File([bin], 'בצלחת.jpg', { type: pic.mime ?? 'image/png' });  // כקובץ, כמו תמונה שהועלתה
}
