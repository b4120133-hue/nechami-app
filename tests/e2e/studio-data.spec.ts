// בדיקות שלב ב של הסטודיו: בלי גוגל. כל מה שהיה בדרייב / בגיליון / בטופס עובר ל-Supabase.
// הכול בדפדפן בלבד: כניסה מדומה (טוקן מזויף) ותשובות מדומות למסד ולאחסון – שום בקשה לא מגיעה לשרת האמיתי, ושום דבר לא נכתב.
// בודקים: אין שום פנייה לגוגל (דרייב / כניסה / גיליון / טופס); סנכרון משימות מול studio_tasks; הודעה ברורה כש-0011 עוד לא הורץ;
// בקשה ליודי עם צירוף (דלי media + studio_requests); מאגר הסטטוס (רשימה, "כבר העליתי", "↩️ לבטל");
// "לפרסם בקהילה" → פריט "מחכה לאישור" (לא מפורסם); "לשמור בספרייה" → טיוטה, ואז "גם לסטטוס?" → מאגר הסטטוס; שירים מ-studio_music.
import { test, expect, REST, TINY_PNG } from './fixtures';                     // כלים משותפים
import type { Page, Route } from '@playwright/test';                           // תיאורי דף ובקשה

const UID = '00000000-0000-4000-8000-000000000abc';                           // משתמש שלא קיים במסד
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); // קידוד JWT
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף, בלי רענון
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,  // כמו ש-Supabase שומר
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }; // כמו ש-Supabase שומר
const GOOGLE = /accounts\.google\.com|googleapis\.com\/(drive|upload|oauth2)|docs\.google\.com|drive\.google\.com/; // כל פנייה לגוגל (חוץ מגופנים / Gemini)
const MISSING = { code: 'PGRST205', message: "Could not find the table 'public.studio_tasks' in the schema cache" }; // מה ש-Supabase עונה כשאין טבלה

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

function watchGoogle(page: Page) {                                            // אוסף כל בקשה לגוגל
  const g: string[] = [];  // הרשימה
  page.on('request', (r) => { if (GOOGLE.test(r.url())) g.push(r.url()); });  // נרשמת
  return g;  // מחזירים
}

test.describe('סטודיו בלי גוגל (שלב ב)', () => {  // כל הבדיקות של שלב ב
  test('משימות: סנכרון מול studio_tasks (מהמסד לטלפון ומהטלפון למסד), בלי שום פנייה לגוגל', async ({ page, guard }) => {  // סנכרון משימות
    const google = watchGoogle(page);                                         // פניות לגוגל
    await fakeStaff(page, 'editor');                                          // עורך
    const remote = { id: 'tRemote1', kind: 'chapter', name: 'משימה מהמסד', start: 1, days: [1, 1, 1, 1, 1, 1, 0], time: '08:00' }; // משימה שכבר במסד
    const hits = await fakeDb(page, { studio_tasks: [{ id: 'tRemote1', data: remote, u: 1000, gone: null }] });  // המסד המדומה
    await page.addInitScript(() => {                                          // משימה שנמצאת רק בטלפון הזה
      if (localStorage.getItem('dailyTasks')) return;                         // רק בטעינה הראשונה
      localStorage.setItem('dailyTasks', JSON.stringify([{ id: 'tLocal1', kind: 'chapter', name: 'משימה מהטלפון', start: 1, days: [1, 1, 1, 1, 1, 1, 0], time: '09:00' }]));  // שמירה בטלפון
    });
    await page.goto('studio/#daily');                                         // התוכן היומי
    await expect(page.locator('#syncOut')).toContainText('✓ מסונכרן');       // הסנכרון הצליח
    const up = hits.filter((h) => h.method === 'POST' && h.url.includes('studio_tasks')); // מה נשמר במסד
    expect(up.length).toBeGreaterThanOrEqual(1);                              // נשמר (סנכרון נוסף ברקע לא משנה את הבדיקה)
    const rows = up[0].body as { id: string; gone: number | null; data: { name: string } }[]; // השורות
    expect(rows.map((r) => r.id)).toEqual(['tLocal1']);                       // רק מה שחדש בטלפון (מה שבמסד לא נשלח שוב)
    expect(up[0].url).toContain('on_conflict=id');                            // עדכון לפי מזהה (upsert)
    const local = await page.evaluate(() => JSON.parse(localStorage.getItem('dailyTasks') || '[]').map((t: { id: string }) => t.id)); // הטלפון אחרי הסנכרון
    expect(local.sort()).toEqual(['tLocal1', 'tRemote1']);                    // שתיהן
    expect(google, 'אין פנייה לגוגל').toEqual([]);                            // בלי דרייב / כניסה / גיליון
    expect(await page.evaluate(() => 'google' in window)).toBe(false);        // ספריית הכניסה של גוגל לא נטענה בכלל
    expect(guard.blocked, 'שום כתיבה לא יצאה לשרת').toEqual([]);              // הכול נענה בדפדפן
    expect(guard.consoleErrors.filter((e) => e.startsWith('pageerror')), 'בלי שגיאות קוד').toEqual([]); // שום קריסה
  });

  test('0011 עוד לא הורץ: הודעה ברורה בעברית, בלי קריסה', async ({ page, guard }) => {  // טבלאות חסרות
    await fakeStaff(page, 'admin');                                           // נחמי
    await page.route('**/rest/v1/studio_**', (r) => ok(r, MISSING, 404));     // אין אף טבלה של הסטודיו
    await page.goto('studio/#daily');                                         // התוכן היומי
    await expect(page.locator('#syncOut')).toContainText('0011_studio_data.sql'); // הודעה ברורה
    await page.locator('#goHome').click();                                    // חזרה לבית
    await page.locator('#hStatus').click();                                   // מאגר הסטטוס
    await expect(page.locator('#stOut')).toContainText('צריך להריץ את 0011'); // גם כאן – הודעה ולא קריסה
    expect(guard.consoleErrors.filter((e) => /pageerror|TypeError|ReferenceError/.test(e)), 'בלי שגיאות קוד').toEqual([]);  // שום קריסה
    expect(guard.blocked).toEqual([]);                                        // שום כתיבה
  });

  test('בקשה ליודי: הצירוף לדלי media, הבקשה ל-studio_requests, ומייל מוכן', async ({ page, guard }) => {  // בקשה עם צירוף
    const google = watchGoogle(page);                                         // פניות לגוגל
    await fakeStaff(page, 'editor');  // עורך
    const hits = await fakeDb(page);                                          // מסד ואחסון מדומים
    await page.goto('studio/');  // הסטודיו
    await page.locator('#hReq').click();                                      // "בקשה חדשה"
    await page.locator('#rqText').fill('בדיקה: סרטון חדש על עוגה');            // הבקשה
    await page.locator('#rqFiles').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: TINY_PNG }); // צירוף
    await page.locator('#rqSend').click();                                    // שליחה
    await expect(page.locator('#rqOut')).toContainText('✓ הבקשה נשמרה');     // נשמר
    await expect(page.locator('#rqMail')).toBeVisible();                      // הכפתור למייל ליודי
    const upl = hits.filter((h) => h.url.includes('/storage/v1/object/media/')); // העלאה לדלי
    expect(upl).toHaveLength(1);  // העלאה אחת
    expect(upl[0].url).toContain(`/object/media/${UID}/`);                    // לתיקייה של המעלה (כלל הדלי)
    const ins = hits.find((h) => h.method === 'POST' && h.url.includes('studio_requests')); // הבקשה במסד
    const b = ins?.body as { id: string; body: string; files: { name: string; path: string }[] };  // גוף הבקשה
    expect(b.id).toMatch(/^r[0-9a-z]+$/);                                     // מזהה כמו אצל יודי
    expect(b.body).toBe('בדיקה: סרטון חדש על עוגה');                          // הטקסט
    expect(b.files[0].name).toBe('a.png');                                    // הצירוף
    expect(b.files[0].path.startsWith(UID + '/')).toBe(true);                 // הנתיב בדלי
    expect(google).toEqual([]);                                               // בלי דרייב
    expect(guard.blocked).toEqual([]);                                        // הכול נענה בדפדפן
    expect(guard.consoleErrors.filter((e) => e.startsWith('pageerror')), 'בלי שגיאות קוד').toEqual([]); // שום קריסה
  });

  test('מאגר הסטטוס: רשימה מהמסד, "כבר העליתי" ו-"↩️ לבטל"', async ({ page, guard }) => {  // מאגר הסטטוס
    await fakeStaff(page, 'editor');  // עורך
    const QID = '9b1c7a2e-0000-4000-8000-00000000c0de';                       // סרטון בתור
    const hits = await fakeDb(page, { studio_status_queue: [{ id: QID, grp: 'g1', part: 1, parts: 1, title: 'סרטון בדיקה', post_at: '2026-01-01T08:00',  // התור המדומה
      rep: 'once', name: 'סרטון בדיקה.mp4', storage_path: `${UID}/a.mp4`, mime: 'video/mp4', size_bytes: 10, done_at: null }] });  // פעם אחת
    await page.goto('studio/');  // הסטודיו
    await page.locator('#hStatus').click();                                   // "להעלאה לסטטוס"
    const card = page.locator('#stList .rdItem', { hasText: 'סרטון בדיקה' }); // הכרטיס
    await expect(card).toBeVisible();  // מוצג
    await card.getByRole('button', { name: '✓ כבר העליתי' }).click();         // עלה
    await expect.poll(() => hits.filter((h) => h.method === 'PATCH').length).toBe(1); // עדכון אחד
    const done = hits.find((h) => h.method === 'PATCH')!;  // העדכון
    expect(done.url).toContain(`id=eq.${QID}`);                               // השורה הנכונה
    expect((done.body as { done_at: string }).done_at).toBeTruthy();          // יצא מהתור (נשאר לביטול)
    await page.getByRole('button', { name: '↩️ לבטל' }).click();              // טעיתי
    await expect.poll(() => hits.filter((h) => h.method === 'PATCH').length).toBe(2); // עוד עדכון
    expect((hits.filter((h) => h.method === 'PATCH')[1].body as { done_at: string | null }).done_at).toBeNull(); // חזר לתור
    expect(guard.blocked).toEqual([]);  // שום כתיבה לא יצאה
    expect(guard.consoleErrors.filter((e) => e.startsWith('pageerror')), 'בלי שגיאות קוד').toEqual([]); // שום קריסה
  });

  test('"לפרסם בקהילה" → פריט "מחכה לאישור" בפינה שנוחשה (לא מתפרסם לבד)', async ({ page, guard }) => {  // פרסום → לאישור
    await fakeStaff(page, 'editor');  // עורך
    const hits = await fakeDb(page, { corners: [  // פינות מדומות
      { id: 'c1', parent_id: null, title: 'מתכונים', icon: '🍲', drive_folder_id: '1R98BMp4Rz2LX_Ukc6X_YmXB-sjLdM1Zw', sort: 1 }, // = המדור 1.1.1 של יודי
      { id: 'c2', parent_id: null, title: 'טיפים לבית', icon: '🏠', drive_folder_id: '1AlB-GVJi-6AAMqS6EXJ_Xf-9HH_INX1i', sort: 2 }] });  // פינה שנייה
    await page.goto('studio/');  // הסטודיו
    await expect(page.locator('#hEdit')).toBeVisible();                       // הסטודיו פתוח
    await page.evaluate((png) => {                                            // כפתור "לפרסם" כמו שהסטודיו מציג אחרי עריכה
      const out = document.createElement('p'); out.id = 'tOut';               // שורת ההודעות
      const blob = new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }); // תמונה קטנה
      const w = (window as unknown as { pubBtn: (s: object, o: HTMLElement) => HTMLElement }).pubBtn({ key: 't:1', name: 'עוגת שוקולד.png', blob, hint: 'מתכון' }, out);  // הכפתור של הסטודיו
      const box = document.createElement('div'); box.id = 'tBox'; box.append(w, out); document.querySelector('#home')!.prepend(box); // בראש הבית
    }, TINY_PNG.toString('base64'));  // התמונה
    await page.locator('#tBox').getByRole('button', { name: '📤 לפרסם בקהילה' }).click(); // פותחים
    const sel = page.locator('#tBox select');                                 // רשימת הפינות
    await expect(sel).toHaveValue('c1');                                      // ניחש "מתכונים" לפי השם
    await page.locator('#tBox').getByRole('button', { name: '✓ לשלוח לאישור בפינה הזו' }).click(); // שולחים
    await expect(page.locator('#tOut')).toContainText('✓ נשלח לנחמי לאישור'); // הודעה
    const it = hits.find((h) => h.method === 'POST' && h.url.includes('/rest/v1/items'))!.body as Record<string, unknown>; // הפריט
    expect(it).toMatchObject({ status: 'pending_review', source: 'studio', corner_id: 'c1', kind: 'image', title: 'עוגת שוקולד', created_by: UID }); // מחכה לאישור
    expect(String(it.storage_path).startsWith(UID + '/')).toBe(true);         // הקובץ בדלי, בתיקייה של המעלה
    expect(guard.blocked).toEqual([]);  // שום כתיבה לא יצאה
    expect(guard.consoleErrors.filter((e) => e.startsWith('pageerror')), 'בלי שגיאות קוד').toEqual([]); // שום קריסה
  });

  test('"לשמור בספרייה" → טיוטה בלי פינה, ואז "גם לסטטוס?" → מאגר הסטטוס (פירוק ההעלאה)', async ({ page, guard }) => {  // ספרייה → סטטוס
    await fakeStaff(page, 'admin');  // נחמי
    const hits = await fakeDb(page, { corners: [{ id: 'c1', parent_id: null, title: 'מתכונים', icon: '🍲', drive_folder_id: 'x', sort: 1 }] });  // פינות מדומות
    await page.goto('studio/');  // הסטודיו
    await expect(page.locator('#hEdit')).toBeVisible();  // הסטודיו פתוח
    await page.evaluate((png) => {                                            // הכפתור "לשמור בספרייה"
      const out = document.createElement('p'); out.id = 'tOut';  // שורת ההודעות
      const blob = new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' });  // תמונה קטנה
      const w = (window as unknown as { libSaveBtn: (s: object, o: HTMLElement) => HTMLElement }).libSaveBtn({ key: 't:2', name: 'תמונה לבדיקה.png', blob }, out);  // הכפתור של הסטודיו
      const box = document.createElement('div'); box.id = 'tBox'; box.append(w, out); document.querySelector('#home')!.prepend(box);  // בראש הבית
    }, TINY_PNG.toString('base64'));  // התמונה
    await page.locator('#tBox').getByRole('button', { name: '📚 לשמור בספרייה (בלי לפרסם)' }).click();  // פותחים
    await expect(page.locator('#tBox select')).toHaveValue('');               // "בלי פינה" (אין ניחוש)
    await page.locator('#tBox').getByRole('button', { name: '✓ לשמור כאן' }).click();  // שומרים
    await expect(page.locator('#tOut')).toContainText('✓ נשמר בספרייה של האפליקציה בלבד'); // נשמר
    const it = hits.find((h) => h.method === 'POST' && h.url.includes('/rest/v1/items'))!.body as Record<string, unknown>;  // הפריט
    expect(it).toMatchObject({ status: 'draft', corner_id: null, source: 'studio' }); // טיוטה פרטית, גם לנחמי
    const sheet = page.locator('#nmStSheet');                                 // "גם לסטטוס?" (המסך של יודי)
    await sheet.getByRole('button', { name: 'כן – לבחור יום ושעה' }).click();  // כן
    await sheet.locator('.stC').uncheck();                                    // בלי חלון יומן
    await sheet.locator('.stOk').click();                                     // "✓ להכניס למאגר הסטטוס"
    await expect(sheet).toContainText('✓ נכנס למאגר הסטטוס');                 // הצליח
    const q = hits.find((h) => h.method === 'POST' && h.url.includes('studio_status_queue'))!.body as Record<string, unknown>; // השורה בתור
    expect(q).toMatchObject({ title: 'תמונה לבדיקה', rep: 'once', part: 1, parts: 1, name: 'תמונה לבדיקה.mp4', mime: 'image/png', size_bytes: TINY_PNG.length }); // הקובץ פורק בדיוק (את השם קובע הקוד של יודי)
    expect(String(q.post_at)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);         // זמן בפורמט של הסטודיו
    expect(String(q.storage_path).startsWith(UID + '/')).toBe(true);          // בדלי
    expect(guard.blocked).toEqual([]);  // שום כתיבה לא יצאה
    expect(guard.consoleErrors.filter((e) => e.startsWith('pageerror')), 'בלי שגיאות קוד').toEqual([]); // שום קריסה
  });

  test('שירים: הרשימה מ-studio_music והקובץ דרך קישור חתום (בלי דרייב)', async ({ page, guard }) => {  // שירים
    const google = watchGoogle(page);  // פניות לגוגל
    await fakeStaff(page, 'editor');  // עורך
    await fakeDb(page, { studio_music: [{ id: 'm1', style: 'happy', title: 'שיר בדיקה', storage_path: `${UID}/music/happy/a.mp3`, mime: 'audio/mpeg' }] });  // שיר מדומה
    await page.goto('studio/');  // הסטודיו
    await expect(page.locator('#hEdit')).toBeVisible();  // הסטודיו פתוח
    await page.evaluate(() => {                                               // בוחר השירים של יודי
      const box = document.createElement('div'); box.id = 'tBox'; document.querySelector('#home')!.prepend(box);  // מקום לרשימה
      const w = window as unknown as { musicPicker: (b: HTMLElement, pick: (m: { id: string }) => Promise<void>, o: HTMLElement) => void; dApi: (p: string) => Promise<Response>; __picked: number };  // הפונקציות של יודי
      w.musicPicker(box, async (m: { id: string }) => { w.__picked = (await (await w.dApi('/files/' + m.id + '?alt=media')).blob()).size; }, box); // כמו "ניגון מהספרייה"
    });
    await expect(page.locator('#tBox')).toContainText('שיר בדיקה');           // השיר מהטבלה
    await expect(page.locator('#tBox')).toContainText('🎈 שמח');              // שם הסגנון של יודי
    await page.locator('#tBox').getByRole('button', { name: '✓ זה' }).click(); // בוחרים
    await expect.poll(() => page.evaluate(() => (window as unknown as { __picked?: number }).__picked)).toBe(14); // הקובץ הגיע מהדלי
    expect(google).toEqual([]);  // בלי גוגל
    expect(guard.blocked).toEqual([]);  // שום כתיבה לא יצאה
    expect(guard.consoleErrors.filter((e) => e.startsWith('pageerror')), 'בלי שגיאות קוד').toEqual([]); // שום קריסה
  });
});

test.describe('תיבה לקלוד של יודי (studio-inbox)', () => {                  // כל "מייל" לקלוד נשמר גם אצלנו
  test('מייל עם NECHAMIT נשמר בתיבה (נושא + טקסט + קוד הדוגמה); מייל אחר – לא', async ({ page }) => {
    await fakeStaff(page, 'editor');                                          // עורך מחובר
    await fakeDb(page);                                                       // מסד מדומה
    const puts: { action: string; subject: string; body: string }[] = [];    // מה נשלח לתיבה
    await page.route('**/functions/v1/studio-inbox', (r) => {                // הפונקציה בשרת – מדומה
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      puts.push(r.request().postDataJSON());
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true,"id":"x"}' });
    });
    await page.goto('studio/');                                               // הסטודיו
    await expect(page.locator('#stBlock')).toHaveCount(0);                   // נפתח (צוות)
    const send = (subject: string, body: string) => page.evaluate(([s, b]) => { // כמו שהסטודיו של יודי שולח
      const a = document.createElement('a');
      a.href = 'mailto:x@example.com?subject=' + encodeURIComponent(s) + '&body=' + encodeURIComponent(b);
      a.addEventListener('click', (e) => e.preventDefault());                // בבדיקה לא פותחים תוכנת מייל
      document.body.appendChild(a); a.click(); a.remove();
    }, [subject, body]);
    const body = 'החלטות של נחמי – בוקר טוב:\n\n✓ 2026-12-10 – מאושר\n\nNECHAMIT-APPROVAL:{"id":"nm1","items":[{"date":"2026-12-10","file":"a.mp4","ok":true}]}\nNECHAMIT-SAMPLE:QUJD+/=:END';
    await send('אישור לנחמית: בוקר טוב [nm1]', body);
    await expect.poll(() => puts.length).toBe(1);                            // נשמר פעם אחת
    expect(puts[0]).toEqual({ action: 'put', subject: 'אישור לנחמית: בוקר טוב [nm1]', body }); // בדיוק כמו המייל (כולל + ו-=)
    await send('שלום', 'סתם מייל');                                           // מייל שאינו לקלוד
    await send('אישור לנחמית: בוקר טוב [nm1]', body);                         // לחיצה כפולה מיד
    await page.waitForTimeout(500);
    expect(puts.length).toBe(1);                                              // לא נשמר שוב, והמייל הרגיל לא נשמר
  });

  test('תמלול שהקריס את הכרטיסייה: בפתיחה הבאה עוברים לבד למנוע המהיר', async ({ page, guard }) => {  // קריסה בטלפון של נחמי
    await fakeStaff(page, 'editor');                                          // עורך
    await fakeDb(page);                                                       // מסד מדומה
    await page.addInitScript(() => { if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('trRun2', 'good'); } }); // התמלול הקודם לא הסתיים
    await page.goto('studio/');                                               // הסטודיו
    await expect(page.locator('#stBlock')).toHaveCount(0);                   // נפתח
    const st = await page.evaluate(() => ({ kind: localStorage.getItem('trKind2'), gpu: localStorage.getItem('trNoGpu2'), run: localStorage.getItem('trRun2'), crashed: (window as unknown as { trCrashed?: string }).trCrashed })); // המצב
    expect(st).toEqual({ kind: 'fast', gpu: '1', run: null, crashed: 'good' }); // עבר למהיר, והסימון נוקה
  });

  test('תמלול בענן: כשיש מפתח בשרת – ברירת המחדל היא הענן, בלי קוד אישי, והשמע נשלח לשרת שלנו', async ({ page, guard }) => {  // בקשה 15.12
    await fakeStaff(page, 'editor');                                          // עורך
    await fakeDb(page);                                                       // מסד מדומה
    const calls: { action: string; audio?: string }[] = [];                  // מה נשלח לשרת
    await page.route('**/functions/v1/transcribe', (r) => {                  // הפונקציה בשרת – מדומה
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const b = r.request().postDataJSON(); calls.push(b);
      const json = b.action === 'ping' ? { ready: true } : { candidates: [{ content: { parts: [{ text: 'שלום לכולן' }] } }] };
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(json) });
    });
    await page.goto('studio/');                                               // הסטודיו
    await expect(page.locator('#stBlock')).toHaveCount(0);                   // נפתח
    await expect.poll(() => page.evaluate(() => typeof (window as unknown as { __cloudTr?: unknown }).__cloudTr === 'function' && (globalThis as unknown as { eval: (s: string) => string }).eval('trKind'))).toBe('gemini'); // עבר לענן
    expect(await page.evaluate(() => (globalThis as unknown as { eval: (s: string) => string }).eval('gemAsk({inlineData:{mimeType:"audio/wav",data:"QUJD"}}).then(j=>gemWords(j).text)'))).toBe('שלום לכולן'); // דרך השרת, בלי קוד
    expect(calls.map((c) => c.action)).toEqual(['ping', 'run']);              // בדיקה ואז תמלול
    expect(calls[1].audio).toBe('QUJD');                                      // השמע עצמו
  });
});
