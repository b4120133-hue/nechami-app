// בדיקות שמונת השיפורים: ניהול על הפריט, תזמון, בקשה → פרסום / לקוח, היום שלי, שיתוף מהגלריה, אישור ביחד, השמורים שלי.
// הכול מדומה – כניסה מזויפת ומסד מזויף, שום כתיבה אמיתית.
import { readFileSync } from 'node:fs';                                        // לקריאת הנוסחאות של מסך הלקוחות
import { test, expect, REST, TINY_PNG, getPublishedAnon } from './fixtures';   // כלים משותפים
import type { Page } from '@playwright/test';
import { balance } from '../../src/lib/balance';                                // החישוב שלנו
import { ilToIso, ilLocal, planByTitle } from '../../src/lib/schedule';       // התזמון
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
const CORNERS = [{ id: 'c-1', parent_id: null, title: 'נחמית', icon: '👩', sort: 1 }, { id: 'c-2', parent_id: null, title: 'מכירות יד 2', icon: '🛍️', sort: 2 }];
type Hit = { method: string; path: string; body: unknown };                   // כתיבה שנתפסה
async function admin(page: Page, o: { items?: Item[]; requests?: object[]; crm?: { customers: object[]; orders: object[] }; rpc?: Record<string, unknown>; fail?: (h: Hit) => boolean }) {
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

const PUB = { status: 'published', kind: 'video', storage_path: 'x/a.mp4', published_at: '2026-12-10T10:00:00Z' } as const;
const LIST = [item(1, { title: 'טיפ באוויר', ...PUB }), item(2, { title: 'בוקר טוב 15.12.26 – לב שמח', kind: 'video', storage_path: 'x/b.mp4' }),
  item(3, { title: 'לילה טוב 14.12.26 – מנוחה', kind: 'video', storage_path: 'x/c.mp4' }), item(4, { title: 'בוקר טוב 01.12.26 – עבר', kind: 'video', storage_path: 'x/d.mp4' })];
const writes = (h: Hit[]) => h.filter((x) => x.path === 'items');

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-14T09:00:00+02:00')); }); // יום שני

test('פינה, מנהלת: מסירים סרטון מתחת לכרטיס, אחרי שאלה אחת, ואפשר להעלות שוב', async ({ page }) => {
  const hits = await admin(page, { items: LIST });
  await page.goto('#/c/c-1');
  await page.getByRole('button', { name: 'אפשרויות: טיפ באוויר' }).click();
  const box = page.getByRole('dialog');
  for (const n of [/לשמור בטלפון/, /לשתף לסטטוס/, /לערוך/]) await expect(box.getByRole('button', { name: n })).toBeVisible(); // הכול במקום אחד
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/options.png` });
  await box.getByRole('button', { name: 'להסיר מהקהילה' }).click();
  expect(writes(hits)).toEqual([]);                                           // קודם שואלים
  await page.getByRole('button', { name: 'כן, להסיר' }).click();
  await expect(page.getByText('הוסר מהקהילה ✓ נשמר בספרייה')).toBeVisible();
  await box.getByRole('button', { name: 'סגירה' }).click();
  expect(writes(hits)[0].body).toMatchObject({ status: 'archived' });
  await page.getByRole('button', { name: 'להעלות לקהילה: טיפ באוויר' }).click();
  await expect(page.getByText('עלה לקהילה ✓')).toBeVisible();
  expect(writes(hits).pop()?.body).toMatchObject({ status: 'published' });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/corner.png`, fullPage: true });
});

test('פינה, מנהלת: "עוד לא בקהילה" – הקרוב ראשון, לפי סוג, ומעלים בלחיצה', async ({ page }) => {
  const hits = await admin(page, { items: LIST });
  await page.goto('#/c/c-1');
  const stock = page.getByRole('region', { name: 'עוד לא בקהילה' });
  await expect(stock.locator('.card .title')).toHaveText([/לילה טוב 14/, /בוקר טוב 15/, /בוקר טוב 01/]);
  await stock.getByRole('button', { name: 'בוקר טוב', exact: true }).click();
  await expect(stock.locator('.card')).toHaveCount(2);
  await stock.getByRole('button', { name: /להעלות לקהילה: בוקר טוב 15/ }).click();
  await expect(stock.getByText('עלה לקהילה ✓')).toBeVisible();
  expect(writes(hits)).toHaveLength(1);
  expect(writes(hits)[0].body).toMatchObject({ status: 'published' });
});

test('פינה, מנהלת: הרבה שמורים → כפתור אחד לתיקייה בספרייה, מסודרת גם לפי חג, והכפולים בצד', async ({ page }) => {
  const v = (n: number, title: string) => item(n, { title, kind: 'video', storage_path: `x/${n}.mp4` });
  await admin(page, { items: [...Array.from({ length: 6 }, (_, n) => v(40 + n, `בוקר טוב ${15 + n}.12.26 – ברכה ${n}`)), v(50, 'ברכה 0 – 15.12.2026'),
    v(51, 'יצירה עם נחמית 16.12.26 – סביבון מקופסה'), v(52, 'יצירה עם נחמית 17.12.26 – כובע'), v(53, 'משהו מעניין 18.12.26 – למוח'), v(54, 'שם אחר לגמרי – 15.12.2026')] });
  await page.goto('#/c/c-1');
  const stock = page.getByRole('region', { name: 'עוד לא בקהילה' });
  await expect(stock.getByText('11 סרטונים שמורים לפינה הזו')).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(0);                          // לא מעמיסים על הפינה
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/stock.png` });
  await stock.getByRole('link').click();
  for (const n of ['בוקר טוב, 6', 'חנוכה, 1', 'יצירה, 1', 'תוכן, 2', 'כפולים ישנים, 1']) await expect(page.getByRole('button', { name: `${n} פריטים` })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kinds2.png` });
  await page.getByRole('button', { name: 'כפולים ישנים, 1 פריטים' }).click();
  await expect(page.locator('.row .r-text > b')).toHaveText([/ברכה 0 – 15\.12\.2026/]);
});

test('פינה, מנהלת: שמירה לטלפון בלחיצה אחת (אנדרואיד / מחשב)', async ({ page }) => {
  await admin(page, { items: LIST });
  await page.route('**/storage/v1/object/sign/**', (r) => r.request().method() === 'POST'
    ? r.fulfill({ json: { signedURL: '/object/sign/media/x/a.mp4?token=t' }, headers: CORS }) : r.fulfill({ contentType: 'video/mp4', headers: { ...CORS, 'Content-Length': '4' }, body: 'test' }));
  await page.goto('#/c/c-1');
  await page.getByRole('button', { name: 'אפשרויות: טיפ באוויר' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: /לשמור בטלפון/ }).click()]);
  expect(file.suggestedFilename()).toBe('טיפ באוויר.mp4');
  await expect(page.getByText(/נשמר ✓/)).toBeVisible();
});

test('פינה, מנהלת: בוחרים קובץ בפינה – ומסך ההעלאה נפתח עם הקובץ, השם והפינה', async ({ page }) => {
  await admin(page, { items: LIST });
  await page.goto('#/c/c-1');
  await page.getByLabel('להעלות לפינה הזו').setInputFiles({ name: 'טריק לכתמים.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') });
  await expect(page.getByLabel('שם', { exact: true })).toHaveValue('טריק לכתמים');
  await expect(page.getByLabel('לאיזו פינה?')).toHaveValue('c-1');
  await expect(page.getByLabel(/טקסט \(לא חובה\)/)).toBeHidden();              // מה שלא חובה – סגור
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/upload.png`, fullPage: true });
});

test('תפריט: קצר, "לסטטוס" ו"עוד" מקופלים, ובלי "איך זה עובד"', async ({ page }) => {
  await admin(page, { items: LIST });
  await page.goto('./');
  await page.getByRole('button', { name: /תפריט/ }).first().click();
  const menu = page.getByRole('navigation', { name: 'תפריט' });
  await expect(menu.getByText('ספרייה')).toBeVisible();
  await expect(menu.getByRole('link', { name: 'להעלות', exact: true })).toBeVisible();        // כניסה אחת להעלאה
  await expect(menu.getByText('סטודיו עריכה')).toBeHidden();
  await expect(menu.getByText('זמני שבת לסטטוס')).toBeHidden();
  await menu.locator('.m-more summary', { hasText: 'לסטטוס' }).click();                    // קבוצת הסטטוס
  await expect(menu.getByText('זמני שבת לסטטוס')).toBeVisible();
  await expect(menu.getByText('קישור לסטטוס')).toBeVisible();
  await menu.locator('.m-more summary', { hasText: 'עוד' }).click();
  await expect(menu.getByText('סטודיו עריכה')).toBeVisible();
  await expect(menu.getByText('כמה נכנסו')).toBeVisible();
  await expect(menu.getByText('איך זה עובד')).toHaveCount(0);
  await expect(menu.getByText('סיכום שבועי')).toHaveCount(0);                              // הוסר מהתפריט
  await expect(menu.getByText('להעלות סרטונים למיון')).toHaveCount(0);                     // נמצא בתוך "להעלות"
  await expect(menu.getByRole('link', { name: 'הגרלה', exact: true })).toHaveCount(0);      // בפינת "הגרלות"
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu.png` });
});

test('להעלות: אפשר לבחור "לשלוח למיון" – ומגיעים למסך ההעלאה למיון', async ({ page }) => {
  await admin(page, { items: [] });
  await page.goto('#/admin/upload');
  await page.getByRole('link', { name: /לשלוח למיון/ }).click();                          // הבחירה בתוך "להעלות"
  await expect(page).toHaveURL(/#\/admin\/sort-upload$/);                                 // המסך הקיים
});

test('"לראות כמו הקהל": פינה מוסתרת (וגם מה שבתוכה) לא בבית, לא בתפריט ולא בכתובת שלה', async ({ page }) => {
  await admin(page, { items: [item(1, { status: 'published', published_at: '2026-12-01T10:00:00Z', corner_id: 'c-h', title: 'פריט מוסתר' })] });
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: [...CORNERS.map((c) => ({ ...c, is_public: true })),
    { id: 'c-h', parent_id: null, title: 'חומרי מקור', icon: null, sort: 3, is_public: false },             // מוסתרת
    { id: 'c-hs', parent_id: 'c-h', title: 'תיקייה בתוך מוסתרת', icon: null, sort: 4, is_public: true }], headers: CORS })); // גלויה, אבל האם מוסתרת
  await page.addInitScript(() => localStorage.setItem('nm2:asPublic', '1'));                // מצב "כמו הקהל"
  await page.goto('./');
  const tiles = page.getByRole('navigation', { name: 'פינות' });
  await expect(tiles.getByRole('link', { name: 'נחמית' })).toBeVisible();                    // גלויה – מופיעה
  await expect(tiles.getByText('חומרי מקור')).toHaveCount(0);                                // מוסתרת – לא
  await page.getByRole('button', { name: /תפריט/ }).first().click();
  const menu = page.getByRole('navigation', { name: 'תפריט' });
  await expect(menu.getByRole('link', { name: 'נחמית' })).toBeVisible();
  await expect(menu.getByText('חומרי מקור')).toHaveCount(0);
  await expect(menu.getByText('הניהול שלי')).toHaveCount(0);                                 // בלי תפריט ניהול
  await page.goto('#/c/c-hs');                                                               // כתובת ישירה לתיקייה בתוך מוסתרת
  await expect(page.getByText('הפינה לא נמצאה')).toBeVisible();
  await page.goto(`#/i/${id(1)}`);                                                           // פריט מפינה מוסתרת
  await expect(page.getByText('הפריט לא נמצא או שהוסר')).toBeVisible();
});

test('קהל בפינה: בלי כפתורי ניהול, והקוד שלהם לא יורד', async ({ page }) => {
  const files: string[] = []; page.on('request', (r) => files.push(r.url()));
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS, headers: CORS }));
  await page.route('**/rest/v1/items**', (r) => r.fulfill({ json: [LIST[0]], headers: CORS }));
  await page.goto('#/c/c-1');
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(page.locator('.tools, .add')).toHaveCount(0);
  expect(files.filter((f) => /CardTools|CornerStock|lib\/admin/.test(f))).toEqual([]);
});

test('ספרייה: מה שהוסר לא מופיע ב"הכול" – רק בלשונית "הוסר"', async ({ page }) => {
  await admin(page, { items: [item(1, { title: 'מתכון טוב' }), item(2, { title: 'מתכון שהוסר', status: 'archived' })] });
  await page.goto('#/admin/library?q=מתכון');
  await expect(page.locator('.row b')).toHaveText(['מתכון טוב']);
  await page.getByRole('button', { name: 'הוסר', exact: true }).click();
  await expect(page.locator('.row b')).toHaveText(['מתכון שהוסר']);
});

test('ספרייה: תיקייה גדולה מחולקת לקטגוריות, ולחיצה על סרטון פותחת אפשרויות', async ({ page }) => {
  const many = Array.from({ length: 10 }, (_, n) => item(20 + n, { title: `${n % 2 ? 'בוקר' : 'לילה'} טוב ${15 + n}.12.26 – א`, kind: 'video', storage_path: `x/${n}.mp4` }));
  await admin(page, { items: many });
  await page.goto('#/admin/library');
  await page.getByRole('button', { name: /^נחמית, 10/ }).click();
  await expect(page.locator('.row')).toHaveCount(0);                           // קודם בוחרים קטגוריה
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kinds.png` });
  await page.getByRole('button', { name: 'בוקר טוב, 5 פריטים' }).click();
  await expect(page.locator('.row')).toHaveCount(5);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kind.png` });
  await page.locator('.row').first().click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'להעלות לקהילה' })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/options-lib.png` });
  await page.getByRole('button', { name: 'סגירה' }).click();
  await page.getByRole('navigation', { name: 'איפה אני בספרייה' }).getByRole('button', { name: 'נחמית' }).click(); // חוזרים לקטגוריות
  await expect(page.getByRole('button', { name: 'לילה טוב, 5 פריטים' })).toBeVisible();
});

test('קופון ב"אפשרויות": רואים את הקופון, משתפים, ועורכים הנחה, קוד ופרטים', async ({ page }) => {
  const C = item(9, { title: 'חנות – 10% הנחה', status: 'published', coupon_code: 'NB7', coupon_store: 'חנות', coupon_deal: '10% הנחה', body: 'על רוב החנות', published_at: '2026-12-10T10:00:00Z' } as Partial<Item>);
  const hits = await admin(page, { items: [C] });
  await page.goto('#/c/c-1');                                                  // בפינה – אותו חלון כמו בספרייה
  await page.getByRole('button', { name: /אפשרויות: חנות – 10% הנחה/ }).click();
  const box = page.getByRole('dialog');
  await expect(box.getByRole('button', { name: 'לשתף את הקופון: חנות' })).toBeVisible();
  await expect(box.getByRole('button', { name: 'להעתיק את הקוד NB7' })).toBeVisible();
  await box.getByRole('button', { name: /לערוך את הקופון/ }).click();
  const ed = page.getByRole('dialog');
  await ed.getByLabel('מה ההנחה').fill('15% הנחה');
  await ed.getByLabel(/פרטים ותנאים/).fill('על כל החנות');
  await ed.getByRole('button', { name: 'שמירה' }).click();
  await expect.poll(() => hits.filter((h) => h.path === 'items').map((h) => h.body)).toContainEqual(expect.objectContaining({ title: 'חנות – 15% הנחה', coupon_deal: '15% הנחה', body: 'על כל החנות' }));
});
