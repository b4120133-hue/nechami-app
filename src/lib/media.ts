// כתובות לתמונות ולסרטונים. הסרטונים יושבים בדרייב, התמונות הממוזערות ב-Supabase (מהיר).
import type { Item } from './types';                                    // תיאור פריט
import { SUPABASE_URL as SUPA } from '../config';                       // כתובת המסד

export function thumbUrl(item: Item): string | null {                    // התמונה הממוזערת של פריט
  if (item.thumb_path) return `${SUPA}/storage/v1/object/public/thumbs/${item.thumb_path}`; // שמורה אצלנו – הכי מהיר
  if (item.drive_file_id) return `https://lh3.googleusercontent.com/d/${item.drive_file_id}=w480-rw`; // גיבוי: ישר מהשרת של גוגל (בלי הפניה של דרייב). ‎-rw = בפורמט WebP, כשליש פחות משקל
  return null;                                                           // אין תמונה (למשל טקסט)
}

export function playerUrl(item: Item): string | null {                   // נגן לסרטון/קובץ
  return item.drive_file_id ? `https://drive.google.com/file/d/${item.drive_file_id}/preview` : null; // הנגן של דרייב
}

export function isNew(item: Item, days = 7): boolean {                    // האם הפריט חדש (ברירת מחדל: שבוע)
  if (!item.published_at) return false;                                  // לא פורסם – לא חדש
  return Date.now() - Date.parse(item.published_at) < days * 864e5;      // פחות מ-X ימים מאז הפרסום
}
