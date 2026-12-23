// בדיקות בקשות נחמי (14.12): "מה מעלים היום", דף מזג אוויר, מה שעבר יומו, חיפוש לפי חודש, וקישור שהופך לכפתור. הכול מדומה.
import { readFileSync, writeFileSync } from 'node:fs';                                       // שמירת הדפים לבדיקה בעין (רק כשמבקשים)
import { test, expect, REST, TINY_PNG, pickCorner } from './fixtures';                     // כלים משותפים
import type { Page } from '@playwright/test';
import { byMonth, dayOf, matches, monthOf } from '../../src/lib/months';       // החיפוש
import { cleanUrl, safeUrl } from '../../src/lib/url';                         // הקישורים
import { balance, todaysChapters } from '../../src/lib/tehillimDays';             // התהילים
import type { Item } from '../../src/lib/types';

const UID = '00000000-0000-4000-8000-000000000ad0';                           // מנהלת מדומה
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
const SESSION = JSON.stringify({ access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
const KEY = `sb-${new URL(REST).hostname.split('.')[0]}-auth-token`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' };
const id = (n: number) => `33333333-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number, o: Partial<Item>): Item => ({ id: id(n), corner_id: 'c-1', title: `פריט ${n}`, kind: 'text', body: 'טקסט', url: null, drive_file_id: null, storage_path: null, mime: null,
  thumb_path: null, status: 'draft', source: 'upload', created_by: UID, published_at: null, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', expires_at: null, published_to: [], advertiser_id: null,
  size_bytes: null, duration_s: null, publish_at: null, publish_quiet: false, ...o });
const CORNERS = [{ id: 'c-1', parent_id: null, title: 'נחמית', icon: '👩', sort: 1 }, { id: 'c-2', parent_id: null, title: 'מכירות יד 2', icon: '🛍️', sort: 2 }, { id: 'c-3', parent_id: null, title: 'פרסומים והמלצות', icon: '📣', sort: 3 }];

type Hit = { method: string; path: string; body: unknown };                   // כתיבה שנתפסה
async function admin(page: Page, o: { items?: Item[]; requests?: object[]; crm?: { customers: object[]; orders: object[] }; rpc?: Record<string, unknown>; fail?: (h: Hit) => boolean; tasks?: object[] }) {
  const hits: Hit[] = [];
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, SESSION]); // "מחוברת"
  await page.route('**/rest/v1/**', (r) => {
    const q = r.request(), u = new URL(q.url()), path = u.pathname.replace(/^.*\/rest\/v1\//, ''), m = q.method();
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (m !== 'GET' && m !== 'HEAD') {                                         // כתיבה → נרשמת
      const h = { method: m, path, body: q.postDataJSON() }; hits.push(h);
      if (o.fail?.(h)) return r.fulfill({ status: 500, json: { message: 'x' }, headers: CORS });
      return r.fulfill({ status: 200, json: o.rpc?.[path] ?? null, headers: CORS });
    }
    if (path === 'staff') return r.fulfill({ json: [{ role: 'admin', display_name: 'נחמי', can_crm: true }], headers: CORS });
    if (path === 'corners') return r.fulfill({ json: CORNERS, headers: CORS });
    if (path === 'studio_tasks') return r.fulfill({ json: o.tasks ?? [], headers: CORS }); // משימות הסטודיו (התהילים)
    if (path === 'requests') return r.fulfill({ json: o.requests ?? [], headers: { ...CORS, 'content-range': `*/${o.requests?.length ?? 0}` } });
    if (path === 'crm_docs') { const rows = u.searchParams.get('col') === 'eq.orders' ? o.crm?.orders : o.crm?.customers; return r.fulfill({ json: rows ?? [], headers: { ...CORS, 'content-range': '*/5' } }); }
    if (path === 'items') {                                                    // סינון פשוט כמו במסד
      const st = u.searchParams.get('status'), one = u.searchParams.get('id'), due = u.searchParams.get('publish_at'), t = u.searchParams.get('title');
      const rows = (o.items ?? []).filter((i) => (!st || st.includes(i.status)) && (!one || one.includes(i.id)) && (!due || i.publish_at) && !t?.startsWith('eq.'));
      return r.fulfill({ json: rows, headers: { ...CORS, 'content-range': `*/${rows.length}` } });
    }
    return r.fulfill({ json: [], headers: CORS });
  });
  await page.route('**/functions/v1/**', (r) => r.fulfill({ json: { sent: 0 }, headers: CORS })); // התראות – מדומות
  await page.route('**/storage/v1/object/**', (r) => r.fulfill({ status: r.request().method() === 'OPTIONS' ? 204 : 200, contentType: 'image/png', body: TINY_PNG, headers: CORS }));
  return hits;
}

const NOW = '2026-12-14T09:00:00+02:00';                                       // יום שני בבוקר
const AD = (n: number, o: Partial<Item>) => item(n, { corner_id: 'c-3', kind: 'image', ...o });
const IDS = ['510', '402', '114', '115', '507', '202', '513', '520', '204', '207', '209', '203']; // הערים במקור
const CODES = [1220, 1560, 1230, 1140, 1250, 1020, 1530, 1250, 1230, 1220, 1140, 1570];
async function sources(page: Page, o: { missing?: boolean } = {}) { // מקורות התחזית והזמנים – מדומים
  await page.route('**/functions/v1/weather', (r) => r.fulfill({ headers: CORS, json: process.env.REAL_W && !o.missing ? JSON.parse(readFileSync(process.env.REAL_W, 'utf8')) : { issued: 'x', cities: Object.fromEntries(IDS.map((c, i) => [c, o.missing && c === '115' ? [] :
    ['2026-12-14', '2026-12-15'].map((date, d) => ({ date, min: 8 + i + d, max: 15 + i + d, code: CODES[i] }))])) } }));
}
const keep = async (page: Page, name: string) => { if (process.env.SHOTS) { const b = await page.locator('main img').evaluate(async (i: HTMLImageElement) => { const a = new Uint8Array(await (await fetch(i.src)).arrayBuffer()); let s = ''; a.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); }); writeFileSync(`${process.env.SHOTS}/${name}.jpg`, Buffer.from(b, 'base64')); } };

test('היום שלי: מה מעלים היום – לפי סדר היום, ומחר', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await admin(page, { items: [
    item(1, { title: 'לילה טוב 14.12.26 – תודה', kind: 'video', storage_path: 'a/1.mp4' }), item(2, { title: 'בוקר טוב 14.12.26 – פורח', kind: 'video', storage_path: 'a/2.mp4' }),
    item(3, { title: 'בוקר טוב 15.12.26 – מחר', kind: 'video', storage_path: 'a/3.mp4' }), item(4, { title: 'לילה טוב 14.12.26 – ישן', status: 'archived' }),
    item(5, { title: 'מבצע בחנות', publish_at: '2026-12-14T16:00:00+02:00' })] });  // תוזמן בלי תאריך בשם
  await page.goto('#/admin/today');
  const box = page.getByRole('region', { name: 'מה מעלים' });
  await expect(box.locator('.row b')).toHaveText(['בוקר טוב: פורח', 'פרק תהילים', 'מבצע בחנות', 'מזג אוויר למחר', 'לילה טוב: תודה']);
  await expect(box.locator('.row', { hasText: 'מבצע' })).toContainText('יעלה לבד לקהילה ב-16:00'); // באותה רשימה, לא בתיבה נפרדת
  await box.getByRole('button', { name: /בוקר טוב/ }).click();                 // נפתח שיתוף במקום
  await expect(box.getByRole('button', { name: /לשתף לסטטוס/ })).toBeVisible();
  await box.getByRole('button', { name: 'מחר', exact: true }).click();
  await expect(box.locator('.row b').first()).toHaveText('בוקר טוב: מחר');
  await expect(box.locator('.row b')).toHaveCount(1);                          // הדפים היומיים – רק ב"היום"
  await box.getByRole('button', { name: 'היום', exact: true }).click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/today.png` });
});

test('מזג אוויר: הדף מוכן מיד, בערב – למחר; עיר בלי נתון → הודעה ולא דף', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T19:00:00+02:00'));
  await admin(page, {}); await sources(page);
  await page.goto('#/admin/weather');
  await expect(page.getByRole('img', { name: 'מזג אוויר, מחר' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'לשתף לסטטוס' })).toBeEnabled();
  await keep(page, 'weather');
  await page.unroute('**/functions/v1/weather'); await sources(page, { missing: true });
  await page.getByRole('button', { name: 'היום', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('עוד אין תחזית לחיפה');
  await expect(page.locator('main img')).toHaveCount(0);
});

test('ספרייה: היום ומחר מסומנים, ומה שעבר יורד לקבוצה סגורה', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await admin(page, { items: [item(1, { title: 'בוקר טוב 13.12.26 – עבר' }), item(2, { title: 'בוקר טוב 16.12.26 – רחוק' }), item(3, { title: 'בוקר טוב 15.12.26 – מחר' }), item(4, { title: 'בוקר טוב 14.12.26 – היום' })] });
  await page.goto('#/admin/library');
  await page.getByRole('button', { name: /^נחמית, 4/ }).click();               // נכנסים לתיקייה
  await expect(page.locator('.r-text > b:visible')).toHaveText([/14\.12/, /15\.12/, /16\.12/]); // הקרוב ראשון, העבר מוסתר
  await expect(page.locator('.row').first()).toContainText('היום ·');
  await expect(page.locator('.row').nth(1)).toContainText('מחר ·');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lib.png` });
  await page.getByText('עבר התאריך (1)').click();
  await expect(page.locator('.row').last()).toContainText('עבר התאריך ·');
});

test('חיפוש: גרש לא מפריע, והחודש הנוכחי ראשון', async ({ page }) => {
  expect(matches('ג׳וניורס – דצמבר 2026', "ג'וניורס דצמבר")).toBe(true);
  expect(matches('ג׳וניורס', 'גוניורס')).toBe(true);
  expect(matches('לבלו חנוכה', 'ג׳וניורס')).toBe(false);
  expect(dayOf('בוקר טוב 14.12.26 – x')).toBe('2026-12-14');
  expect(monthOf({ title: 'מבצע ינואר', created_at: NOW, published_at: null })).toBe('2027-01'); // בלי שנה: הקרוב
  expect(monthOf({ title: 'מבצע נובמבר 2025', created_at: NOW, published_at: null })).toBe('2025-11');
  expect(monthOf({ title: 'ג׳וניורס', created_at: '2026-10-02T10:00:00Z', published_at: null })).toBe('2026-10');
  expect(byMonth([item(1, { title: 'א ינואר 2027' }), item(2, { title: 'א נובמבר 2026' }), item(3, { title: 'א דצמבר 2026' })], new Date(NOW)).map((g) => g.month)).toEqual(['2026-12', '2027-01', '2026-11']);
  await page.clock.setFixedTime(new Date(NOW));
  await admin(page, { items: [AD(1, { title: 'ג׳וניורס – נובמבר 2026' }), AD(2, { title: 'ג׳וניורס – דצמבר 2026' }), AD(3, { title: 'לבלו חנוכה' })] });
  await page.goto('#/admin/library');
  await page.getByRole('searchbox').fill("ג'וניורס");
  await expect(page.locator('.row b')).toHaveText(['ג׳וניורס – דצמבר 2026', 'ג׳וניורס – נובמבר 2026']);
  await expect(page.locator('h3.month')).toHaveText(['דצמבר 2026', 'נובמבר 2026']);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/search.png` });
});

test('קישור: רק כתובת רגילה; נשמר בהעלאה ומוצג לקהל ככפתור', async ({ page }) => {
  expect(cleanUrl(' example.co.il/a ')).toBe('https://example.co.il/a'); expect(cleanUrl('')).toBeNull();
  for (const bad of ['javascript:alert(1)', 'שלום', 'a b.com', 'data:text/html,x']) expect(() => cleanUrl(bad), bad).toThrow('הקישור לא תקין');
  expect(safeUrl('javascript:alert(1)')).toBeNull();
  await page.clock.setFixedTime(new Date(NOW));
  const hits = await admin(page, { items: [item(1, { title: 'עם קישור', status: 'published', url: 'https://example.co.il/a' })] });
  await page.goto('#/admin/upload');
  await page.getByLabel('שם', { exact: true }).fill('ג׳וניורס');
  await pickCorner(page, 'לאיזו פינה?', ['פרסומים והמלצות']);
  await page.getByText(/^עוד אפשרויות/).click();                              // מה שלא חובה – סגור
  await page.getByLabel(/^קישור/).fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByRole('alert')).toContainText('הקישור לא תקין'); expect(hits.filter((h) => h.path === 'items')).toEqual([]);
  await page.getByLabel(/^קישור/).fill('example.co.il/a');
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'עלה לקהילה' })).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).toMatchObject({ title: 'ג׳וניורס – דצמבר 2026', kind: 'link', url: 'https://example.co.il/a' });
  await page.goto(`#/i/${id(1)}`);
  await expect(page.getByRole('link', { name: 'לפתיחת הקישור' })).toHaveAttribute('href', 'https://example.co.il/a');
});

test('תהילים בתוך "היום שלי": הפרק של היום לפי ההגדרות שלה, פרק קצר בדף אחד, ומשם לשיתוף', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T09:00:00+02:00'));       // יום שלישי
  const TEH = { id: 't1', data: { id: 't1', kind: 'chapter', start: 99, offset: 1, startDate: '2026-12-06', days: [1, 1, 1, 1, 1, 1, 0], theme: 'lilac', font: 'heebo', nikud: true, shem: 'short', maxSize: 58, themeSet: 1 }, gone: null };
  const hits = await admin(page, { tasks: [TEH] });
  await page.route('**/sefaria.org/**', (r) => r.fulfill({ headers: CORS, json: { he: Array.from({ length: 14 }, (_, i) => `פסוק קצר מספר ${i + 1} לבדיקה`) } })); // הפרק – מדומה
  await page.goto('#/admin/today');
  const box = page.getByRole('region', { name: 'מה מעלים' });
  const row = box.getByRole('button', { name: /תהילים · פרק ק״ח/ });           // 9 ימים מ-6.12 (בלי שבת), מתחילה ב-99 ועוד אחד → ק״ח
  await row.click();
  await expect(box.locator('.teh-pages img')).toHaveCount(1);                 // 14 פסוקים → דף אחד
  const dl = page.waitForEvent('download');                                   // במחשב: נשמר כקובץ
  await box.getByRole('button', { name: 'לשתף לסטטוס' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^תהילים_108_1\.jpg$/);
  await expect(row).toContainText('שותף היום');
  const w = hits.find((h) => h.path.startsWith('studio_tasks'))!;              // נרשם כמו בסטודיו
  expect((w.body as { data: { sent: string; start: number } }).data).toMatchObject({ sent: '2026-12-15', start: 99 });
});

test('תהילים: של שבת עולה ביום ראשון יחד עם של ראשון; שישי – רק שלו; קי״ט – דף "תעצרו רגע"; פרק ארוך – בלי דף של שני פסוקים', async ({ page }) => {
  const T = { id: 't1', kind: 'chapter' as const, start: 99, offset: 0, startDate: '2026-12-06', days: [1, 1, 1, 1, 1, 1, 1] }; // ההגדרה שלה מ-20.12
  expect(todaysChapters(T, new Date(2026, 11, 18, 9))).toEqual([111]);       // שישי – רק הפרק של שישי
  expect(todaysChapters(T, new Date(2026, 11, 19, 9))).toEqual([]);          // שבת – כלום
  expect(todaysChapters(T, new Date(2026, 11, 20, 9))).toEqual([112, 113]);  // ראשון – של שבת ושל ראשון
  expect(todaysChapters(T, new Date(2026, 11, 21, 9))).toEqual([114]);       // שני – ממשיכים בלי לדלג
  expect(todaysChapters(T, new Date(2026, 11, 27, 9))).toEqual([119, 120]);  // ראשון הבא
  const pages = balance([...Array(10)].map(() => ({ h: 100 })), 800);        // 10 פסוקים, 8 בדף: פעם 8+2
  expect(pages.map((p) => p.length)).toEqual([5, 5]);                        // עכשיו 5+5
  await page.clock.setFixedTime(new Date('2026-12-27T09:00:00+02:00'));       // ראשון שבו יוצא קי״ט
  await admin(page, { tasks: [{ id: 't1', data: { ...T, theme: 'lilac', font: 'heebo', themeSet: 1 }, gone: null }] });
  await page.route('**/sefaria.org/**', (r) => r.fulfill({ headers: CORS, json: { he: Array.from({ length: 14 }, (_, i) => `פסוק קצר מספר ${i + 1} לבדיקה`) } }));
  await page.goto('#/admin/today');
  const box = page.getByRole('region', { name: 'מה מעלים' });
  await box.getByRole('button', { name: /תהילים · פרק קי״ט \+ ק״כ/ }).click();
  await expect(box.locator('.teh-pages img')).toHaveCount(2);                 // קי״ט = דף אחד, ק״כ (קצר) = דף אחד
});
