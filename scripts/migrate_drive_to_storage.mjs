// מעביר את הקבצים של הפריטים הישנים מגוגל דרייב לאחסון של האפליקציה (הדלי "media"), וממלא storage_path + thumb_path.
// אחרי ההעברה הפריט מתנגן מהאחסון שלנו; drive_file_id נשאר רק לתיעוד (ושלא ייכנס פעמיים).
// הרצה (מתיקיית v2), עם מפתח השרת של Supabase בסביבה – לא בקוד ולא במאגר:
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate_drive_to_storage.mjs [--dry]
// קבצים בתיקיות הפרטיות של הדרייב (הספרייה) דורשים גם כרטיס גישה של חשבון גוגל שיש לו גישה אליהם:
//   GOOGLE_ACCESS_TOKEN=...   (בלי זה – עוברים רק הקבצים הציבוריים, השאר מדווחים ומדולגים)
// לא מוחק כלום מהדרייב: רק מעתיק. אפשר להריץ שוב – מה שכבר הועבר מדולג.
import { execFileSync } from 'node:child_process';                          // ffmpeg לתמונה ממוזערת (אם מותקן)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';  // קבצים זמניים
import { tmpdir } from 'node:os';                                           // תיקייה זמנית
import { join } from 'node:path';                                           // נתיבים

const URL = process.env.SUPABASE_URL ?? 'https://iaexoqubblgancpjhbgz.supabase.co'; // כתובת המסד
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;                          // מפתח השרת (לא מודפס לעולם)
const GTOKEN = process.env.GOOGLE_ACCESS_TOKEN;                             // גישה לקבצים הפרטיים (לא חובה)
const DRY = process.argv.includes('--dry');                                 // רק לבדוק, בלי להעלות
const MAX = 50 * 1048576;                                                   // התקרה לקובץ בתוכנית החינמית
if (!KEY) { console.error('חסר SUPABASE_SERVICE_ROLE_KEY בסביבה'); process.exit(1); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };                  // כותרות לכל בקשה למסד

async function driveFile(id) {                                              // מוריד קובץ מהדרייב; null = אין גישה
  if (GTOKEN) {                                                             // עם גישה – דרך ה-API (גם פרטי)
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: 'Bearer ' + GTOKEN } });
    if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') };
  }
  const r = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`); // ציבורי – בלי כניסה
  const type = r.headers.get('content-type') ?? '';
  if (!r.ok || type.startsWith('text/html')) return null;                   // דף כניסה של גוגל = קובץ פרטי
  return { buf: Buffer.from(await r.arrayBuffer()), type };
}

function frameThumb(buf, ext) {                                             // פריים מהסרטון → WebP קטן (בעזרת ffmpeg)
  const dir = mkdtempSync(join(tmpdir(), 'nm-thumb-'));                     // תיקייה זמנית
  try {
    writeFileSync(join(dir, 'in.' + ext), buf);                             // הסרטון לקובץ
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', '1', '-i', join(dir, 'in.' + ext), '-frames:v', '1',
      '-vf', 'scale=480:-2', '-q:v', '70', join(dir, 'out.webp')]);         // שנייה 1, רוחב 480
    return readFileSync(join(dir, 'out.webp'));
  } catch { return null; }                                                  // אין ffmpeg / לא הצליח – בלי תמונה
  finally { rmSync(dir, { recursive: true, force: true }); }                // מנקים
}

async function put(bucket, path, buf, type) {                               // העלאה לדלי
  const r = await fetch(`${URL}/storage/v1/object/${bucket}/${encodeURI(path)}`, {
    method: 'POST', headers: { ...H, 'Content-Type': type, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }, body: buf });
  if (!r.ok) throw new Error(`${bucket} ${r.status} ${await r.text()}`);
}

const list = await fetch(`${URL}/rest/v1/items?select=id,title,kind,drive_file_id,thumb_path&storage_path=is.null&drive_file_id=not.is.null`, { headers: H });
if (!list.ok) { console.error('לא הצלחנו לקרוא את הפריטים', list.status); process.exit(1); }
const items = await list.json();                                            // מה עוד בדרייב
console.log(`פריטים שעוד בדרייב: ${items.length}${DRY ? ' (בדיקה בלבד)' : ''}`);
let moved = 0, skipped = 0, total = 0;                                      // סיכום
for (const it of items) {
  const f = await driveFile(it.drive_file_id);
  if (!f) { console.log('⏭  אין גישה (קובץ פרטי):', it.title); skipped++; continue; }
  if (f.buf.length > MAX) { console.log('⏭  גדול מ-50MB:', it.title, (f.buf.length / 1048576).toFixed(1) + 'MB'); skipped++; continue; }
  const ext = f.type.includes('mp4') ? 'mp4' : f.type.includes('quicktime') ? 'mov' : f.type.split('/')[1]?.split(';')[0] || 'bin'; // סיומת
  const path = `drive/${it.drive_file_id}.${ext}`;                          // הנתיב בדלי (קבוע – הרצה חוזרת דורסת את אותו קובץ)
  total += f.buf.length;
  if (DRY) { console.log('✓ ', it.title, (f.buf.length / 1048576).toFixed(1) + 'MB'); moved++; continue; }
  await put('media', path, f.buf, f.type);                                  // הקובץ עצמו
  let thumb = it.thumb_path;                                                // תמונה ממוזערת (אם אין עדיין)
  if (!thumb) {
    const t = it.kind === 'video' ? frameThumb(f.buf, ext) : null;          // מסרטון – פריים
    if (t) { thumb = `drive-${it.drive_file_id}.webp`; await put('thumbs', thumb, t, 'image/webp'); }
  }
  const up = await fetch(`${URL}/rest/v1/items?id=eq.${it.id}`, {           // מעדכנים את הפריט
    method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ storage_path: path, thumb_path: thumb, size_bytes: f.buf.length, mime: f.type }) });
  if (!up.ok) throw new Error('עדכון הפריט נכשל: ' + up.status);
  console.log('✓ ', it.title); moved++;
}
console.log(`הועברו ${moved}, דולגו ${skipped}, סה"כ ${(total / 1048576).toFixed(1)}MB`);
