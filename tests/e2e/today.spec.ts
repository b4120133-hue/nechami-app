// בדיקות שמונת השיפורים: ניהול על הפריט, תזמון, בקשה → פרסום / לקוח, היום שלי, שיתוף מהגלריה, אישור ביחד, השמורים שלי.
// הכול מדומה – כניסה מזויפת ומסד מזויף, שום כתיבה אמיתית.
import { readFileSync } from 'node:fs';                                        // לקריאת הנוסחאות של מסך הלקוחות
import { test, expect, REST, TINY_PNG, getPublishedAnon, pickCorner } from './fixtures';   // כלים משותפים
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
const REQ = { id: id(90), kind: 'yad2_paid', name: 'שרה', phone: '0501234567', data: { graphics: 'without', text: 'עגלה כמו חדשה, 900 שקל' }, photo_path: 'req/a.jpg', for_shabbat: null, status: 'new', created_at: '2026-12-12T10:00:00Z' };

test('מנהלת: "להסיר מהקהילה" על הפריט עצמו, באישור, ואפשר להחזיר', async ({ page }) => {
  const hits = await admin(page, { items: [item(1, { status: 'published', published_at: '2026-12-10T10:00:00Z' })] });
  await page.goto(`#/i/${id(1)}`);
  await page.getByRole('button', { name: 'להסיר מהקהילה' }).click();
  expect(hits.filter((h) => h.path === 'items')).toEqual([]);                  // עוד לא ירד – קודם שואלים
  await page.getByRole('button', { name: 'כן, להסיר' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'הוסר מהקהילה' })).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).toMatchObject({ status: 'archived' });
  await page.getByRole('button', { name: 'להעלות לקהילה' }).click();
  await expect(page.getByText('עלה לקהילה ✓')).toBeVisible();
});

test('ספרייה: "בקהילה" היא רשימה אחת, ומורידים ישר ממנה – ואפשר להחזיר', async ({ page }) => {
  const hits = await admin(page, { items: [item(1, { title: 'סרטון באוויר', status: 'published', published_at: '2026-12-10T10:00:00Z' }), item(2, { title: 'רק בספרייה' })] });
  await page.goto('#/admin/library');
  await page.getByRole('button', { name: 'בקהילה', exact: true }).click();
  await expect(page.locator('.folders')).toHaveCount(0);                       // בלי לחפש בתיקיות
  await expect(page.locator('.row b')).toHaveText(['סרטון באוויר']);
  await page.getByRole('button', { name: /סרטון באוויר/ }).click();                // לוחצים על השורה → אפשרויות
  await page.getByRole('dialog').getByRole('button', { name: 'להסיר מהקהילה' }).click();
  expect(hits.filter((h) => h.path === 'items')).toEqual([]);                  // קודם שואלים
  await page.getByRole('button', { name: 'כן, להסיר' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'הוסר מהקהילה' })).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).toMatchObject({ status: 'archived' });
  await page.getByRole('button', { name: /להעלות לקהילה/ }).click();
  await expect(page.getByText(/עלה לקהילה ✓/)).toBeVisible();
  expect(hits.filter((h) => h.path === 'items').pop()?.body).toMatchObject({ status: 'published' });
});

test('קהל: אין כפתורי ניהול, והקוד שלהם לא יורד', async ({ page, request }) => {
  const [it] = await getPublishedAnon(request); const files: string[] = [];
  page.on('request', (r) => files.push(r.url()));
  await page.goto(`#/i/${it.id}`);
  await expect(page.getByRole('button', { name: /אהבתי/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'להסיר מהקהילה' })).toHaveCount(0);
  expect(files.filter((f) => /ItemAdmin|EditItem/.test(f))).toEqual([]);
});

test('עריכה על הפריט: השם החדש מופיע מיד', async ({ page }) => {
  const hits = await admin(page, { items: [item(1, { status: 'published', published_at: '2026-12-10T10:00:00Z' })] });
  await page.goto(`#/i/${id(1)}`);
  await page.getByRole('button', { name: /לערוך/ }).click();
  await page.getByRole('dialog').getByLabel('שם').fill('שם מתוקן');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('שם מתוקן').first()).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).not.toHaveProperty('publish_at'); // לא נוגעים בתזמון של פריט שבאוויר
});

test('תזמון מ"אפשרויות": נשמר כטיוטה עם הרגע הנכון בשעון ישראל; שעה שעברה – נדחית', async ({ page }) => {
  const hits = await admin(page, { items: [item(1, {})] });
  await page.goto('#/admin/library');
  await page.getByRole('button', { name: /^נחמית/ }).click();
  await page.getByRole('button', { name: /פריט 1/ }).click();
  await page.getByRole('button', { name: /לתזמן ליום ושעה/ }).click();
  const f = page.getByLabel(/שיעלה לבד/);
  await f.fill('2020-01-01T07:00'); await page.getByRole('button', { name: 'לשמור תזמון' }).click();
  await expect(page.getByRole('alert')).toContainText('כבר עברה');
  await f.fill('2030-07-14T07:00'); await page.getByRole('button', { name: 'לשמור תזמון' }).click();
  await expect(page.getByText(/תוזמן ✓/)).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).toMatchObject({ status: 'draft', publish_at: '2030-07-14T04:00:00.000Z' }); // קיץ: 3 שעות הפרש
});

test('תזמון לפי התאריך שבשם: רק עתידי, בלי שבת, בלי כפולים', () => {
  const d = (n: number, title: string, o: Partial<Item> = {}) => item(n, { title, kind: 'video', storage_path: 'x/y.mp4', ...o });
  const plan = planByTitle([
    d(1, 'בוקר טוב 14.12.26 – א'), d(2, 'לילה טוב 14.12.26 – ב'), d(3, 'לילה טוב 14.12.26 – כפול'), d(4, 'בוקר טוב 07.12.26 – עבר'),
    d(5, 'לילה טוב 18.12.26 – ליל שבת'), d(6, 'שבת שלום 18.12.26 – יום שישי'), d(7, 'בוקר טוב 19.12.26 – שבת'), d(8, 'הבוקר הזה עוד לא היה – 15.12.2026'),
    d(9, 'בוקר טוב 16.12.26', { status: 'published' }), d(10, 'בוקר טוב 17.12.26', { publish_at: '2026-12-17T05:00:00Z' }), d(11, 'בוקר טוב 20.12.26', { storage_path: null, drive_file_id: 'd' }),
  ], new Date('2026-12-13T20:00:00Z'));
  expect(plan.map((p) => [p.id, p.at])).toEqual([[id(1), '2026-12-14T07:00'], [id(2), '2026-12-14T20:30'], [id(6), '2026-12-18T10:00']]);
  expect(ilToIso('2026-12-14T07:00')).toBe('2026-12-14T05:00:00.000Z');        // חורף: שעתיים
  expect(ilLocal('2026-12-14T05:00:00Z')).toBe('2026-12-14T07:00');
});

test('ספרייה: "לתזמן את כולם" – שואל, ורק אחרי "כן" שולח', async ({ page }) => {
  const hits = await admin(page, { items: [item(1, { title: 'בוקר טוב 14.12.35 – א', storage_path: 'x/y.mp4' }), item(2, { title: 'לילה טוב 17.12.35 – ב', storage_path: 'x/z.mp4' })], rpc: { 'rpc/schedule_items': 2 } });
  await page.goto('#/admin/library');
  await page.getByRole('button', { name: 'לתזמן את כולם' }).click();
  expect(hits.filter((h) => h.path.startsWith('rpc/schedule'))).toEqual([]);
  await page.getByRole('button', { name: 'כן, לתזמן' }).click();
  await expect(page.getByText('2 סרטונים תוזמנו ✓')).toBeVisible();
  expect(hits.find((h) => h.path === 'rpc/schedule_items')?.body).toEqual({ p_list: [{ id: id(1), at: '2035-12-14 07:00' }, { id: id(2), at: '2035-12-17 20:30' }] });
});

test('בקשה → פרסום: הכול מחכה במסך ההעלאה, ושום דבר לא עולה לבד', async ({ page }) => {
  const hits = await admin(page, { requests: [REQ] });
  await page.goto('#/admin/requests');
  await page.getByRole('button', { name: /להפוך לפרסום/ }).click();
  await expect(page.getByLabel('שם', { exact: true })).toHaveValue('עגלה כמו חדשה');
  await expect(page.getByLabel(/^טקסט/)).toHaveValue('עגלה כמו חדשה, 900 שקל\nלפרטים: 0501234567');
  await expect(page.getByRole('group', { name: 'לאיזו פינה?' })).toHaveAttribute('data-value', 'c-2');             // מכירות יד 2
  await expect(page.locator('.drop')).toContainText('תמונה.jpg');              // התמונה כבר בפנים
  expect(hits).toEqual([]);
});

test('טקסט בלבד: מתפרסם בלי קובץ', async ({ page }) => {
  const hits = await admin(page, {});
  await page.goto('#/admin/upload');
  await page.getByLabel('שם', { exact: true }).fill('הודעה');
  await pickCorner(page, 'לאיזו פינה?', ['נחמית']);
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByRole('alert')).toContainText('צריך קובץ, טקסט או קישור');
  await page.getByText(/^עוד אפשרויות/).click();
  await page.getByLabel(/^טקסט/).fill('שלום לכולן');
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByText('עלה לקהילה ✓')).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).toMatchObject({ kind: 'text', status: 'published', body: 'שלום לכולן', storage_path: null });
});

test('בקשה בתשלום → לקוח, עם מה שהוזמן', async ({ page }) => {
  const hits = await admin(page, { requests: [REQ], rpc: { 'rpc/request_to_client': { num: 1008, name: 'שרה', existed: false } } });
  await page.goto('#/admin/requests');
  await page.getByRole('button', { name: /להוסיף ללקוחות/ }).click();
  await expect(page.getByText('נוסף ללקוחות ✓ מספר 1008')).toBeVisible();
  const body = hits.find((h) => h.path === 'rpc/request_to_client')!.body as { p_request: string; p_note: string };
  expect(body.p_request).toBe(REQ.id); expect(body.p_note).toContain('236');    // 200 + מע"מ
});

test('היום שלי: אישורים, בקשות, מה עולה היום, וחובות', async ({ page }) => {
  const today = ilLocal(new Date()).slice(0, 10);
  await admin(page, { requests: [REQ], items: [item(1, { status: 'pending_review', title: 'מחכה לי' }), item(2, { title: 'עולה היום', publish_at: ilToIso(`${today}T23:58`) })],
    crm: { customers: [{ id: 'k1', doc: { id: 'k1', name: 'חנות א' } }, { id: 'k2', doc: { id: 'k2', name: 'שילמה' } }],
      orders: [{ id: 'o1', doc: { customerId: 'k1', amount: 1000, channel: 'murshe', orderDate: '2026-12-01', payments: [{ amount: 180 }] } }, { id: 'o2', doc: { customerId: 'k2', amount: 500, channel: 'cash', orderDate: '2026-12-01', payments: [{ amount: 500 }] } }] } });
  await page.goto('#/');
  await page.getByRole('link', { name: /היום שלי/ }).first().click();
  await expect(page.getByText('מחכה לי')).toBeVisible();
  await expect(page.getByText(/· שרה/)).toBeVisible();
  await expect(page.locator('.row', { hasText: 'עולה היום' })).toContainText('יעלה לבד לקהילה ב-23:58');
  await expect(page.getByText(/חנות א/)).toContainText('1,000');                // 1180 פחות 180
  await expect(page.getByText(/שילמה/)).toHaveCount(0);
});

test('חובות: אותה תוצאה בדיוק כמו במסך הלקוחות', () => {
  const src = readFileSync('crm/index.html', 'utf8').split(/\r?\n/);          // הנוסחאות המקוריות, ישר מהקובץ
  const need = [/^const VAT\b|\bVAT=/, /^const pad=/, /^const ymd=/, /^const today=/, /^const r2=/, /^const otype=/, /^const cnt=/, /^function baseAmount/, /^const startOf=/, /^function nCharges/, /^function money/, /^const dueOf=/,
    /^const brN=/, /^const barterTotal=/, /^const paidOf=/, /^const hasBarter=/, /^function cashDue/, /^const balOf=/, /^function addMonths/, /^function brMonths/];
  const code = need.map((n) => { const l = src.find((x) => n.test(x)); if (!l) throw new Error('לא נמצא במסך הלקוחות: ' + n); return l; }).join('\n');
  const theirs = new Function(code + '\nreturn balOf;')() as (o: object) => number;
  const pick = <T,>(a: T[], k: number) => a[k % a.length];
  for (let k = 0; k < 4000; k++) {                                             // אלפי צירופים
    const o = { amount: pick([0, 100, 99.9, '1500', 333.33], k), channel: pick(['murshe', 'patur', 'cash'], k), vatIncl: k % 4 === 0, type: pick(['once', 'series', 'monthly', undefined], k >> 1), count: pick([1, 3, '4', ''], k),
      priceMode: pick(['per', 'total'], k >> 2), start: pick(['2026-08-31', '2026-01-15', '', '2027-03-01'], k >> 1), orderDate: pick(['2026-10-30', '2026-12-01'], k), end: pick(['', '2026-11-30', '2028-01-01'], k),
      payments: pick([undefined, [], [{ amount: 50 }, { amount: '20.5' }]], k), barter: pick([undefined, { on: false }, { on: true, mode: 'all', value: 100 }, { on: true, mode: 'part', value: 40, start: '2026-09-10' }, { on: true, mode: 'extra', value: 10 }], k >> 1) };
    expect(balance(o as never), JSON.stringify(o)).toBe(theirs(o));
  }
});

test('אישור ביחד: מאשר את מה שסומן, ואומר מה לא הצליח', async ({ page }) => {
  const hits = await admin(page, { items: [1, 2, 3].map((n) => item(n, { status: 'pending_review' })), rpc: { 'rpc/review_item': 'published' }, fail: (h) => h.path === 'rpc/review_item' && (h.body as { p_item: string }).p_item === id(2) });
  await page.goto('#/admin/review');
  await page.getByRole('button', { name: 'לאשר כמה יחד' }).click();
  await page.getByRole('button', { name: /פריט 1/ }).click();
  await page.getByRole('button', { name: /פריט 2/ }).click();
  await page.getByRole('button', { name: /לאשר ולפרסם 2/ }).click();
  await expect(page.getByRole('alert')).toContainText('1 אושרו. לא הצליח: פריט 2');
  expect(hits.filter((h) => h.path === 'rpc/review_item').map((h) => (h.body as { p_item: string }).p_item)).toEqual([id(1), id(2)]); // השלישי לא נגעו בו
});

test('השמורים שלי: מה שסומן בלב, בלי התחברות', async ({ page, request, guard }) => {
  const [a, b] = await getPublishedAnon(request);
  await page.goto('#/liked');
  await expect(page.getByText('עוד אין כאן כלום')).toBeVisible();
  await page.evaluate((ids) => localStorage.setItem('nm2:liked', JSON.stringify(ids)), [a.id, b.id, '00000000-0000-4000-8000-00000000dead']);
  await page.reload();
  await expect(page.locator('.grid .card')).toHaveCount(2);
  await expect(page.locator('.grid .card').first()).toContainText(b.title);    // האחרון שסומן – ראשון
  expect(guard.consoleErrors).toEqual([]);
});

test.describe('שיתוף מהגלריה', () => {
  test.use({ serviceWorkers: 'allow' });                                       // כאן צריך את sw.js האמיתי
  test('הקובץ ששותף מחכה במסך ההעלאה, ונמחק מהמגירה', async ({ page }) => {
    await page.goto('./');                                                     // כניסה ראשונה – ה-SW מותקן
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise<void>((ok) => (navigator.serviceWorker.controller ? ok() : navigator.serviceWorker.addEventListener('controllerchange', () => ok(), { once: true })))));
    await page.evaluate(([k, v, uid]) => { localStorage.setItem(k, v); localStorage.setItem('nm2:staff:' + uid, JSON.stringify({ uid, role: 'admin', name: 'נחמי', crm: true })); }, [KEY, SESSION, UID]);
    await page.evaluate(() => {                                                // בדיוק מה שהטלפון שולח
      const f = document.createElement('form'); f.method = 'POST'; f.action = './share'; f.enctype = 'multipart/form-data';
      const t = document.createElement('input'); t.name = 'text'; t.value = 'טקסט מוואטסאפ'; f.append(t);
      const i = document.createElement('input'); i.type = 'file'; i.name = 'file';
      const d = new DataTransfer(); d.items.add(new File([new Uint8Array(2000)], 'my_video.mp4', { type: 'video/mp4' })); i.files = d.files; f.append(i);
      document.body.append(f); f.submit();
    });
    await expect(page.locator('.drop')).toContainText('my_video.mp4');
    await expect(page.getByLabel('שם', { exact: true })).toHaveValue('my video');
    await expect(page.getByLabel(/^טקסט/)).toHaveValue('טקסט מוואטסאפ');
    expect(await page.evaluate(() => caches.has('share-in'))).toBe(false);
  });
});

test('ספרייה: טיוטה – אפשר לצפות בה ולמחוק אותה לזבל (באישור)', async ({ page }) => {      // בקשה 17.12
  const hits = await admin(page, { items: [item(2, { title: 'מחמאה בטיוטה', kind: 'image', storage_path: 'cards/a.jpg' })] });
  await page.goto('#/admin/library');
  await page.getByRole('button', { name: /^נחמית, 1/ }).click();               // התיקייה של הפינה
  await page.getByRole('button', { name: /מחמאה בטיוטה/ }).click();             // אפשרויות
  const box = page.getByRole('dialog');
  await box.getByRole('button', { name: 'לצפות' }).click();
  await expect(box.locator('.see')).toBeVisible();                             // הקובץ מוצג
  await box.getByRole('button', { name: 'למחוק (לזבל)' }).click();
  expect(hits.filter((h) => h.path === 'items')).toEqual([]);                  // קודם שואלים
  await box.getByRole('button', { name: 'כן, לזבל' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'הועבר לזבל' })).toBeVisible();
  expect(hits.find((h) => h.path === 'items')?.body).toMatchObject({ status: 'archived' });
});
