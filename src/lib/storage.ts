// הקבצים עצמם (סרטונים, תמונות, PDF) – באחסון של Supabase, בדלי הפרטי "media". אין דרייב ואין כניסה לגוגל.
// מי שמותר לו לראות את הפריט במסד מקבל "קישור חתום" לקובץ, שתקף לכמה שעות (הכלל יושב במסד: 0009_media_storage.sql).
// העלאה: בחתיכות של 6MB (TUS) – אם הרשת נופלת באמצע, ממשיכים מאיפה שנעצר ולא מתחילים מחדש.
import { SUPABASE_KEY, SUPABASE_URL } from '../config';                    // כתובת ומפתח ציבורי
import { hasStoredSession, supabase } from './supabase';                   // "נציג" קל: הספרייה האמיתית נטענת רק כשמשתמשים בו
import type { Item } from './types';                                       // תיאור פריט

export const MEDIA = 'media';                                              // שם הדלי של הקבצים
const SIGN_FOR = 6 * 3600;                                                 // קישור חתום תקף 6 שעות
const cache = new Map<string, { url: string; until: number }>();           // קישורים שכבר קיבלנו (לא מבקשים שוב)

export function isStored(item: Pick<Item, 'storage_path'>): boolean {      // הקובץ כבר אצלנו (ולא בדרייב)?
  return !!item.storage_path;
}

async function token(): Promise<string> {                                  // "מי אני" לבקשה: צוות מחובר – הכרטיס שלו; קהל – המפתח הציבורי
  if (!hasStoredSession()) return SUPABASE_KEY;                            // קהל: בלי לטעון את ספריית Supabase
  const { data } = await supabase.auth.getSession();                       // הכרטיס הנוכחי (מתחדש לבד)
  return data.session?.access_token ?? SUPABASE_KEY;                       // אין כרטיס – כמו קהל
}

export async function mediaUrl(path: string): Promise<string> {            // קישור זמני לצפייה בקובץ
  const hit = cache.get(path);                                             // כבר יש קישור בתוקף?
  if (hit && hit.until > Date.now() + 60_000) return hit.url;              // משתמשים בו
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${MEDIA}/${encodeURI(path)}`, { // מבקשים חתימה
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: SIGN_FOR }),                         // לכמה זמן
  });
  if (!res.ok) throw new Error(res.status === 400 || res.status === 404 ? 'הקובץ לא זמין כרגע' : 'אין חיבור כרגע. נסו שוב'); // אין הרשאה / אין קובץ / אין רשת
  const { signedURL } = await res.json() as { signedURL: string };         // הנתיב החתום
  const url = `${SUPABASE_URL}/storage/v1${signedURL}`;                    // הכתובת המלאה
  cache.set(path, { url, until: Date.now() + SIGN_FOR * 1000 });           // נזכרים בו
  return url;
}

export async function uploadMedia(file: File, onProgress?: (p: number) => void): Promise<string> { // העלאה לדלי; מחזיר את הנתיב
  const { data } = await supabase.auth.getSession();                       // הכרטיס (המסד בודק שזה צוות)
  const s = data.session;
  if (!s) throw new Error('צריך להתחבר מחדש');
  const ext = (file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? file.type.split('/')[1] ?? 'bin').toLowerCase(); // סיומת (mp4)
  const path = `${s.user.id}/${crypto.randomUUID()}.${ext}`;               // התיקייה של המעלה + שם אקראי (לא נחשף שם הקובץ)
  const { Upload } = await import('tus-js-client');                        // ספריית ההעלאה בחתיכות – נטענת רק כאן
  await new Promise<void>((ok, fail) => {
    const up = new Upload(file, {
      endpoint: `${SUPABASE_URL}/storage/v1/upload/resumable`,             // נקודת ההעלאה של Supabase
      retryDelays: [0, 2000, 5000, 10000, 20000],                          // רשת נפלה → מנסים שוב, עם הפסקות גדלות
      headers: { authorization: 'Bearer ' + s.access_token, apikey: SUPABASE_KEY, 'x-upsert': 'false' }, // מי מעלה; לא דורסים קובץ קיים
      uploadDataDuringCreation: true,                                      // חוסך סבב ברשת
      removeFingerprintOnSuccess: true,                                    // לא שומרים "המשך" אחרי שהצליח
      metadata: { bucketName: MEDIA, objectName: path, contentType: file.type || 'application/octet-stream', cacheControl: '31536000' }, // לאן ומה
      chunkSize: 6 * 1024 * 1024,                                          // Supabase דורש בדיוק 6MB לחתיכה
      onProgress: (sent, total) => onProgress?.(total ? sent / total : 0), // אחוזים לפס ההתקדמות
      onError: (e) => fail(new Error(/413|too large|maximum/i.test(String(e)) ? 'הקובץ גדול מדי (עד 50MB)' // גדול מהמותר
        : /403|row-level|unauthorized/i.test(String(e)) ? 'אין הרשאה להעלות' : 'ההעלאה נכשלה. בדקו שיש אינטרנט ונסו שוב')),
      onSuccess: () => ok(),                                               // עלה
    });
    up.findPreviousUploads().then((prev) => {                              // העלאה קודמת של אותו קובץ שנקטעה?
      if (prev.length) up.resumeFromPreviousUpload(prev[0]);               // ממשיכים ממנה
      up.start();                                                          // מתחילים
    }, () => up.start());
  });
  return path;
}

export async function removeMedia(path: string): Promise<void> {           // מחיקת קובץ שעלה אבל לא נשמר כפריט (שלא יישאר יתום)
  await supabase.storage.from(MEDIA).remove([path]);                       // המסד מתיר רק קובץ שלי שעוד לא שויך
}

export async function downloadMedia(path: string, onProgress?: (p: number) => void): Promise<Blob> { // הורדה (לשיתוף לסטטוס)
  const res = await fetch(await mediaUrl(path));                           // דרך הקישור החתום
  if (!res.ok || !res.body) throw new Error('לא הצלחנו להוריד את הקובץ (' + res.status + ')');
  const total = Number(res.headers.get('Content-Length')) || 0;            // גודל – בשביל אחוזים
  const reader = res.body.getReader(); const parts: BlobPart[] = []; let got = 0; // קוראים בחתיכות
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;                                // עוד חתיכה
    if (total) onProgress?.(got / total);                                  // אחוזים
  }
  return new Blob(parts, { type: res.headers.get('Content-Type') ?? 'application/octet-stream' }); // הקובץ השלם
}

export async function makeThumb(file: File): Promise<Blob | null> {        // תמונה ממוזערת (480 רוחב) מהקובץ עצמו, בטלפון
  try {
    let src: CanvasImageSource; let w: number; let h: number;              // מקור התמונה וגודלו
    if (file.type.startsWith('image/')) {                                  // תמונה: מקטינים אותה
      const bmp = await createImageBitmap(file); src = bmp; w = bmp.width; h = bmp.height;
    } else if (file.type.startsWith('video/')) {                           // סרטון: לוקחים פריים מהשנייה הראשונה
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';            // אייפון: בלי קול ובתוך הדף
      v.src = URL.createObjectURL(file);
      await new Promise<void>((ok, fail) => {
        const t = setTimeout(() => fail(new Error('timeout')), 15000);     // לא נתקעים יותר מ-15 שניות
        v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); }; // קופצים קצת פנימה (לא מסך שחור)
        v.onseeked = () => { clearTimeout(t); ok(); };                     // הפריים מוכן
        v.onerror = () => { clearTimeout(t); fail(new Error('video')); };  // הדפדפן לא מכיר את הפורמט
      });
      src = v; w = v.videoWidth; h = v.videoHeight;
      setTimeout(() => URL.revokeObjectURL(v.src), 1000);                  // מנקים מהזיכרון
    } else return null;                                                    // PDF וכו' – בלי תמונה
    if (!w || !h) return null;
    const scale = Math.min(1, 480 / w);                                    // רוחב עד 480
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);           // מציירים מוקטן
    const webp = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.75)); // WebP – הכי קל
    if (webp && webp.type === 'image/webp') return webp;
    return await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.8)); // דפדפן בלי WebP (אייפון ישן) → JPEG
  } catch { return null; }                                                 // לא הצליח – הפריט יעלה בלי תמונה, לא קריטי
}

export async function uploadThumb(blob: Blob): Promise<string | null> {    // שמירת התמונה הממוזערת (דלי ציבורי thumbs)
  const path = `${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`; // שם אקראי
  const { error } = await supabase.storage.from('thumbs').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  return error ? null : path;                                              // נכשל – בלי תמונה, לא עוצרים את ההעלאה
}
