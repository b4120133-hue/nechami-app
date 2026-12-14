// בדיקות התהילים היומי בסטודיו (בקשת נחמי, 14.12): פרק ארוך מצטופף כדי לחסוך דף, "פרק הבא" רק מציג ולא מזיז את הסדרה,
// "📌 זה הפרק של היום" קובע להמשך, ויום חדש בונה את המסך מחדש. הכול מדומה – כולל טקסט הפרקים.
import { readFileSync } from 'node:fs';                                        // טקסט אמיתי (רק כשמבקשים ידנית)
import { test, expect, REST } from './fixtures';                               // כלים משותפים
import type { Page, Route } from '@playwright/test';                           // תיאורי דף ובקשה

const UID = '00000000-0000-4000-8000-000000000abc';                           // משתמש שלא קיים במסד
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); // קידוד JWT
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף, בלי רענון
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,  // כמו ש-Supabase שומר
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }; // כמו ש-Supabase שומר

type Hit = { method: string; url: string; body: unknown };                     // בקשה שנתפסה
const ok = (r: Route, body: unknown = [], status = 200, headers: Record<string, string> = {}) => // תשובה מדומה
  r.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });  // עונים בדפדפן
const bodyOf = (r: Route): unknown => { try { return r.request().postDataJSON(); } catch { return null; } }; // גוף הבקשה (JSON)

async function fakeStaff(page: Page, role: 'admin' | 'editor') {              // "מחובר" עם תפקיד – בדפדפן בלבד
  const ref = new URL(REST).hostname.split('.')[0];                           // מזהה הפרויקט (שם המפתח בזיכרון)
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify(SESSION)]); // כניסה שמורה
  await page.route('**/rest/v1/staff**', (r) => {                             // טבלת staff – מדומה
    const one = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object'); // שורה אחת או רשימה
    const row = { role, display_name: 'בדיקה' };  // השורה
    return ok(r, one ? row : [row]);  // עונים
  });
}

async function fakeDb(page: Page, data: Record<string, unknown[]> = {}) {      // כל טבלאות הסטודיו + פריטים + אחסון – מדומים
  const hits: Hit[] = [];                                                     // מה נשלח
  const tables = ['studio_tasks', 'studio_status_queue', 'studio_status_posted', 'studio_requests', 'studio_music', 'corners', 'items'];  // הטבלאות המדומות
  for (const t of tables) {  // כל טבלה
    await page.route(`**/rest/v1/${t}**`, (r) => {                            // הטבלה t
      const m = r.request().method();                                         // GET / POST / PATCH / HEAD…
      if (m !== 'GET' && m !== 'HEAD') hits.push({ method: m, url: r.request().url(), body: bodyOf(r) }); // כתיבה → נרשמת (לא יוצאת)
      if (m === 'HEAD') return r.fulfill({ status: 200, headers: { 'content-range': '*/3' }, body: '' }); // ספירה ("3 מחכים")
      if (m === 'GET') return ok(r, data[t] ?? []);                           // קריאה → הנתונים של הבדיקה
      if (m === 'POST' && (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')) return ok(r, { id: '11111111-2222-4333-8444-555555555555' }, 201); // הוספה עם החזרת מזהה
      return r.fulfill({ status: m === 'POST' ? 201 : 204, body: '' });       // הוספה / עדכון / מחיקה
    });
  }
  await page.route('**/storage/v1/object/**', (r) => {                        // האחסון (העלאה / חתימה / הורדה)
    const m = r.request().method(), url = r.request().url();  // סוג וכתובת
    if (url.includes('/object/sign/')) {                                      // קישור חתום
      if (m === 'POST') return ok(r, { signedURL: '/object/sign/media/x.bin?token=t' }); // בקשת חתימה
      return r.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from('ID3-test-bytes') }); // הקובץ עצמו
    }
    hits.push({ method: m, url, body: null });                                // העלאה → נרשמת
    return ok(r, { Key: 'media/x' });                                         // "עלה"
  });
  return hits;  // מה נשלח
}


const task = (o: object = {}) => ({ id: 'tTeh', kind: 'chapter', name: 'תהילים יומי', start: 99, startDate: '2026-12-06', offset: 1, days: [1, 1, 1, 1, 1, 1, 0], time: '08:00',
  font: 'heebo', theme: 'lilac', themeSet: 1, maxSize: 58, top: 300, bottom: 230, nikud: true, nums: true, shem: 'short', title: 'תהילים', footer: 'הקהילה של נחמי', ...o }); // כמו המשימה של נחמי

async function open(page: Page, at: string, verses = 43, words = 9, t = task()) { // פותח את המסך היומי בתאריך נתון
  await page.clock.setFixedTime(new Date(at));                                // "היום"
  await fakeStaff(page, 'admin');                                            // נחמי
  const hits = await fakeDb(page, { studio_tasks: [{ id: t.id, data: t, u: 1000, gone: null }] }); // המשימה במסד
  await page.route('**/storage/v1/object/public/pool/**', (r) => r.fulfill({ status: 404, body: '' })); // אין עיצוב מיוחד
  await page.route('https://www.sefaria.org/**', (r) => {                    // טקסט הפרק
    const n = /Psalms\.(\d+)/.exec(r.request().url())![1], dir = process.env.REAL_PS; // מספר הפרק; תיקייה עם טקסט אמיתי לבדיקה בעין
    return dir ? r.fulfill({ contentType: 'application/json', body: readFileSync(`${dir}/ps${n}.json`, 'utf8') }) // אמיתי
      : ok(r, { he: Array.from({ length: verses }, () => Array(words).fill('מִזְמוֹר').join(' ')) }); // מדומה
  });
  await page.goto('studio/#daily');                                          // המסך היומי
  await expect(page.locator('#tkList')).toContainText('✓ מוכן');             // הדפים מוכנים
  return hits;                                                               // מה נשלח למסד
}
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('dailyTasks') || '[]')[0].offset as number); // ההזזה השמורה

test.describe('תהילים יומי', () => {                                          // כל בדיקות התהילים
  test('הפרק של היום: לפי הסדרה של נחמי (14.12 = ק״ז, 15.12 = ק״ח, אחרי שבת ממשיך רגיל)', async ({ page }) => { // הפרק המדויק
    await open(page, '2026-12-14T09:00:00+02:00');                            // שני
    await expect(page.locator('#tkList')).toContainText('היום, יום ב׳ 14.12: פרק ק״ז'); // היום, התאריך והפרק
    await expect(page.locator('#tkList')).toContainText('הבא, יום ג׳ 15.12: פרק ק״ח'); // ומה הבא
    const ch = (d: string) => page.evaluate((x) => { const w = window as unknown as { dtChapterFor: (d: Date) => { ch: number; skip: boolean } }; return w.dtChapterFor(new Date(x)); }, d); // הפרק בתאריך
    expect((await ch('2026-12-15T09:00:00+02:00')).ch).toBe(108);             // מחר
    expect((await ch('2026-12-18T09:00:00+02:00')).ch).toBe(111);             // שישי
    expect((await ch('2026-12-20T09:00:00+02:00')).ch).toBe(112);             // ראשון – ממשיך ברצף
  });

  test('פרק הבא / קודם רק מציגים; "זה הפרק של היום" קובע', async ({ page }) => { // הצצה
    await open(page, '2026-12-14T09:00:00+02:00', 5);                         // פרק קצר
    const box = page.locator('#tkList');                                      // הכרטיס
    await box.getByRole('button', { name: 'פרק הבא' }).click();               // מציצים קדימה
    await expect(box).toContainText('מוצג פרק ק״ח');                          // מוצג הפרק הבא
    await expect(box).toContainText('מחר הסדרה ממשיכה כרגיל');                // מוסבר שזה לא משנה
    expect(await saved(page)).toBe(1);                                        // הסדרה לא זזה
    await box.getByRole('button', { name: 'לפרק של היום' }).click();          // חזרה
    await expect(box).toContainText('14.12: פרק ק״ז');                        // היום
    await box.getByRole('button', { name: 'פרק קודם' }).click();              // אחורה
    await box.getByRole('button', { name: 'זה הפרק של היום' }).click();       // קובעים
    await expect(box).toContainText('14.12: פרק ק״ו');                         // נקבע
    expect(await saved(page)).toBe(0);                                        // ונשמר
  });

  test('פרק ארוך מצטופף וחוסך דף (4 במקום 5)', async ({ page }) => { // ציפוף
    await open(page, '2026-12-14T09:00:00+02:00', 56, 5);                     // 56 פסוקים של שורה אחת: בריווח הרגיל 13 בדף = 5 דפים
    const n = await page.locator('#tkList .dtPage').count();                  // כמה דפים יצאו
    console.log('pages', n);                                                  // לבדיקה בעין
    if (process.env.REAL_PS) for (let i = 0; i < n; i++) {                    // שמירת הדפים לבדיקה בעין
      const b = await page.locator('#tkList .dtPage').nth(i).evaluate((c) => (c as HTMLCanvasElement).toDataURL('image/jpeg', 0.8)); // הדף
      (await import('node:fs')).writeFileSync(`${process.env.REAL_PS}/out${i + 1}.jpg`, Buffer.from(b.split(',')[1], 'base64')); // קובץ
    }
    expect(n).toBe(4);                                                        // ארבעה ולא חמישה
  });

  test('האפליקציה נשארה פתוחה מאתמול → ביום חדש מוצג הפרק החדש', async ({ page }) => { // יום חדש
    await open(page, '2026-12-14T23:00:00+02:00', 5);                         // אתמול בלילה
    await expect(page.locator('#tkList')).toContainText('יום ב׳ 14.12: פרק ק״ז'); // הפרק של אתמול
    await page.clock.setFixedTime(new Date('2026-12-15T08:00:00+02:00'));      // בוקר חדש
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // חוזרים לאפליקציה
    await expect(page.locator('#tkList')).toContainText('היום, יום ג׳ 15.12: פרק ק״ח'); // הפרק של היום
  });
});
