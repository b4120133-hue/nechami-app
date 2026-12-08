// הקבצים של הסטודיו (סרטונים, תמונות, צירופים לבקשות, מוזיקה) – בדלי הפרטי "media" של Supabase, בלי דרייב ובלי כניסה לגוגל.
// אותו חוזה כמו v2/src/lib/storage.ts (uploadMedia / mediaUrl / removeMedia / makeThumb / uploadThumb) – עותק זמני בצד הסטודיו.
// אחרי המיזוג עם v2 אפשר להחליף את הקובץ הזה ב-import מ-'../lib/storage' (ההבדל היחיד: כאן קובץ קטן עולה בבקשה אחת, בלי TUS).
import { SUPABASE_KEY, SUPABASE_URL } from '../config';                    // כתובת ומפתח ציבורי
import { supabase } from '../lib/supabase';                                // החיבור (עם הכניסה של הצוות)

export const MEDIA = 'media';                                              // שם הדלי (נוצר ב-0009_media_storage.sql)
export const MAX_BYTES = 50 * 1048576;                                     // התקרה של הדלי: 50MB לקובץ
const CHUNK = 6 * 1048576;                                                 // מעל 6MB – העלאה בחתיכות (TUS), כמו ש-Supabase ממליץ
const SIGN_FOR = 6 * 3600;                                                 // קישור חתום לצפייה – 6 שעות
const cache = new Map<string, { url: string; until: number }>();           // קישורים שכבר קיבלנו

async function session() {                                                 // הכניסה של איש הצוות (הכרטיס + מזהה)
  const { data } = await supabase.auth.getSession();                       // מה שמור בטלפון
  if (!data.session) throw new Error('צריך להתחבר מחדש לאפליקציה');         // אין כניסה → הודעה ברורה
  return data.session;                                                     // יש
}

function extOf(file: File): string {                                       // סיומת לשם הקובץ בדלי
  return (file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? file.type.split('/')[1]?.split(';')[0] ?? 'bin').toLowerCase(); // mp4 / webm / jpg
}

function upErr(e: unknown): Error {                                        // שגיאת העלאה → משפט בעברית
  const s = String((e as { message?: string })?.message ?? e);              // הטקסט של השגיאה
  if (/413|too large|maximum|exceeded/i.test(s)) return new Error('הקובץ גדול מדי (עד 50MB)'); // מעל התקרה
  if (/mime|415|not supported|invalid_mime/i.test(s)) return new Error('סוג הקובץ הזה לא נשמר אצלנו (רק סרטון, תמונה, PDF או שיר)'); // סוג לא מורשה בדלי
  if (/bucket not found|404/i.test(s)) return new Error('האחסון של הקבצים עוד לא הופעל במסד (0009). שאר הסטודיו עובד'); // הדלי עוד לא נוצר
  if (/403|row-level|unauthorized|policy/i.test(s)) return new Error('אין הרשאה להעלות'); // לא צוות / לא בתיקייה שלו
  return new Error('ההעלאה נכשלה. בודקים שיש אינטרנט ומנסים שוב');          // כל השאר (בדרך כלל רשת)
}

export async function uploadMedia(file: File, onProgress?: (p: number) => void): Promise<string> { // העלאה לדלי; מחזיר את הנתיב
  if (file.size > MAX_BYTES) throw new Error('הקובץ גדול מדי (עד 50MB). מקצרים או מכווצים ומנסים שוב'); // לפני שמבזבזים רשת
  const s = await session();                                               // מי מעלה (המסד בודק שזה צוות)
  const path = `${s.user.id}/${crypto.randomUUID()}.${extOf(file)}`;       // התיקייה של המעלה + שם אקראי (כלל הדלי דורש את זה)
  const type = (file.type || 'application/octet-stream').split(';')[0];    // סוג הקובץ בלי ";codecs=..." (הדלי בודק את הסוג)
  if (file.size <= CHUNK) {                                                // קובץ קטן: בקשה אחת
    onProgress?.(0);                                                       // התחלנו
    const { error } = await supabase.storage.from(MEDIA).upload(path, file, { contentType: type, cacheControl: '31536000', upsert: false }); // מעלים
    if (error) throw upErr(error);                                         // נכשל → הודעה בעברית
    onProgress?.(1);                                                       // הסתיים
    return path;                                                           // הנתיב בדלי
  }
  const { Upload } = await import('tus-js-client');                        // קובץ גדול: ספריית ההעלאה בחתיכות – נטענת רק כאן
  await new Promise<void>((ok, fail) => {                                  // מחכים לסוף ההעלאה
    const up = new Upload(file, {  // העלאה בחתיכות
      endpoint: `${SUPABASE_URL}/storage/v1/upload/resumable`,             // נקודת ההעלאה של Supabase
      retryDelays: [0, 2000, 5000, 10000, 20000],                          // רשת נפלה → מנסים שוב, עם הפסקות גדלות
      headers: { authorization: 'Bearer ' + s.access_token, apikey: SUPABASE_KEY, 'x-upsert': 'false' }, // מי מעלה; לא דורסים
      uploadDataDuringCreation: true,                                      // חוסך סבב ברשת
      removeFingerprintOnSuccess: true,                                    // לא שומרים "המשך" אחרי שהצליח
      metadata: { bucketName: MEDIA, objectName: path, contentType: type, cacheControl: '31536000' }, // לאן ומה
      chunkSize: CHUNK,                                                    // Supabase דורש בדיוק 6MB לחתיכה
      onProgress: (sent, total) => onProgress?.(total ? sent / total : 0), // אחוזים
      onError: (e) => fail(upErr(e)),                                      // נכשל → הודעה בעברית
      onSuccess: () => ok(),                                               // עלה
    });
    up.findPreviousUploads().then((prev) => {                              // העלאה קודמת של אותו קובץ שנקטעה?
      if (prev.length) up.resumeFromPreviousUpload(prev[0]);               // ממשיכים ממנה
      up.start();                                                          // מתחילים
    }, () => up.start());                                                  // לא הצלחנו לבדוק – פשוט מתחילים
  });
  return path;                                                             // הנתיב בדלי
}

export async function mediaUrl(path: string, seconds = SIGN_FOR): Promise<string> { // קישור זמני (חתום) לקובץ
  const hit = seconds === SIGN_FOR ? cache.get(path) : undefined;          // כבר יש קישור בתוקף? (רק לקישורי הצפייה הרגילים)
  if (hit && hit.until > Date.now() + 60_000) return hit.url;              // משתמשים בו
  const { data, error } = await supabase.storage.from(MEDIA).createSignedUrl(path, seconds); // מבקשים חתימה
  if (error || !data?.signedUrl) throw new Error('הקובץ לא זמין כרגע');     // אין קובץ / אין הרשאה / אין רשת
  if (seconds === SIGN_FOR) cache.set(path, { url: data.signedUrl, until: Date.now() + seconds * 1000 }); // נזכרים בו
  return data.signedUrl;                                                   // הכתובת המלאה
}

export async function fetchMedia(path: string): Promise<Response> {        // הקובץ עצמו (לניגון / לשליחה לוואטסאפ)
  const r = await fetch(await mediaUrl(path));                             // דרך הקישור החתום
  if (!r.ok) throw new Error('לא הצלחתי להוריד את הקובץ (' + r.status + ')'); // לא עבר
  return r;                                                                // התשובה (blob / json)
}

export async function removeMedia(path: string): Promise<boolean> {        // מחיקת קובץ מהדלי (ניקוי)
  const { error } = await supabase.storage.from(MEDIA).remove([path]);     // המסד מתיר: נחמי – הכול; צוות – קובץ שלו שלא שויך לפריט
  return !error;                                                           // הצליח?
}

export async function makeThumb(file: File): Promise<Blob | null> {        // תמונה ממוזערת (480 רוחב) מהקובץ עצמו, בטלפון
  try {
    let src: CanvasImageSource; let w: number; let h: number;              // מקור התמונה וגודלו
    if (file.type.startsWith('image/')) {                                  // תמונה: מקטינים אותה
      const bmp = await createImageBitmap(file); src = bmp; w = bmp.width; h = bmp.height;  // מקטינים מהתמונה עצמה
    } else if (file.type.startsWith('video/')) {                           // סרטון: פריים מתחילת הסרטון
      const v = document.createElement('video');                           // נגן נסתר
      v.muted = true; v.playsInline = true; v.preload = 'auto';            // אייפון: בלי קול ובתוך הדף
      v.src = URL.createObjectURL(file);                                   // הקובץ מהזיכרון
      await new Promise<void>((ok, fail) => {  // מחכים לפריים
        const t = setTimeout(() => fail(new Error('timeout')), 15000);     // לא נתקעים יותר מ-15 שניות
        v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); }; // קצת פנימה (לא מסך שחור)
        v.onseeked = () => { clearTimeout(t); ok(); };                     // הפריים מוכן
        v.onerror = () => { clearTimeout(t); fail(new Error('video')); };  // הדפדפן לא מכיר את הפורמט
      });
      src = v; w = v.videoWidth; h = v.videoHeight;                        // הפריים והגודל
      setTimeout(() => URL.revokeObjectURL(v.src), 1000);                  // מנקים מהזיכרון
    } else return null;                                                    // PDF / שיר – בלי תמונה
    if (!w || !h) return null;                                             // אין גודל – מוותרים
    const scale = Math.min(1, 480 / w);                                    // רוחב עד 480
    const c = document.createElement('canvas');                            // קנבס לציור מוקטן
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);     // המידות החדשות
    c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);           // מציירים
    const webp = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.75)); // WebP – הכי קל
    if (webp && webp.type === 'image/webp') return webp;                   // הדפדפן תומך
    return await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.8)); // אחרת JPEG
  } catch { return null; }                                                 // לא הצליח – בלי תמונה (לא קריטי)
}

export async function uploadThumb(blob: Blob): Promise<string | null> {    // שמירת התמונה הממוזערת (הדלי הציבורי thumbs)
  const path = `${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`; // שם אקראי
  const { error } = await supabase.storage.from('thumbs').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }); // מעלים
  return error ? null : path;                                              // נכשל – בלי תמונה
}
