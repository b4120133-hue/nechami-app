// "להגיש בצלחת": שולחים את תמונת המנה ל-Worker של הצלחת ומקבלים את אותו אוכל בצלחת יפה (רק צוות מחובר).
import { supabase } from './supabase';                                     // בשביל הכניסה של המשתמש
import { API_PROXY, onOwnDomain } from '../config';                        // הכתובת שלנו (טלפונים כשרים)

const URL_PLATE = onOwnDomain() ? `${API_PROXY}/_plate` : 'https://nechami-plate.b4120133.workers.dev'; // מהכתובת שלנו – דרכה; אחרת – ישר

async function shrink(file: File, max = 1280): Promise<Blob> {             // מקטינים לפני שליחה (מהיר יותר)
  const bmp = await createImageBitmap(file);                               // פתיחת התמונה
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));            // יחס הקטנה
  const c = document.createElement('canvas');                              // משטח ציור
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); // הגודל החדש
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);             // מציירים
  return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('לא הצלחתי לקרוא את התמונה'))), 'image/jpeg', 0.88)); // JPG
}

export async function toPlate(photo: File, note = ''): Promise<File> {     // תמונה → אותה מנה בצלחת
  const { data } = await supabase.auth.getSession();                       // הכניסה הנוכחית
  const token = data.session?.access_token;                                // אסימון הכניסה
  if (!token) throw new Error('צריך להיות מחוברים כדי להשתמש בצלחת');       // לא מחובר
  const fd = new FormData();                                               // הבקשה
  fd.append('image', await shrink(photo), 'in.jpg');                       // התמונה
  if (note.trim()) fd.append('extra', note.trim());                        // הערה (לא חובה)
  let res: Response;                                                       // התשובה
  try { res = await fetch(URL_PLATE, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: fd }); } // שולחים
  catch { throw new Error('אין חיבור כרגע. בודקים שיש אינטרנט ומנסים שוב'); } // רשת
  if (res.status === 401) throw new Error('רק הצוות יכול להשתמש בצלחת');    // לא צוות
  if (!res.ok) {                                                           // תקלה אחרת
    const j = await res.json().catch(() => ({} as { error?: string }));    // מה קרה
    throw new Error(j.error === 'limit' ? 'נגמרו הצלחות להיום. מחר אפשר שוב' : 'הצלחת לא יצאה הפעם. מנסים שוב בעוד דקה'); // הודעה פשוטה
  }
  const blob = await res.blob();                                           // התמונה שחזרה
  return new File([blob], 'בצלחת.jpg', { type: 'image/jpeg' });            // כקובץ, כמו תמונה שהועלתה
}
