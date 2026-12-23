// קוד קופון, והחלוקה של נחמית (בקשת נחמי, 14.12). הכול מדומה בדפדפן.
import { test, expect, REST, pickCorner } from './fixtures';
import type { Page } from '@playwright/test';

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const C = (n: number, title: string, parent: number | null = null) => ({ id: id(n), title, icon: '⭐', sort: n, parent_id: parent && id(parent), is_public: true, keywords: [], drive_folder_id: null });
const CORNERS = [C(1, 'מתכונים'), C(2, 'טיפים לבית'), C(3, 'נחמית'), C(4, 'קופונים'), C(11, 'מתכונים של נחמית', 1), C(12, 'מתכונים של נחמי', 1)];
const item = (n: number, title: string, corner: number, more: object = {}) => ({ id: id(n), title, corner_id: id(corner), kind: 'text', status: 'published', source: 'upload', body: 'פרטים', published_at: '2026-12-10T08:00:00Z',
  created_at: '2026-12-10T08:00:00Z', updated_at: '2026-12-10T08:00:00Z', published_to: [], ...more });
const COUPON = item(51, 'חנות לדוגמה – 10% הנחה', 4, { coupon_code: 'NEHAMI10', coupon_store: 'חנות לדוגמה', coupon_deal: '10% הנחה', url: 'https://example.com/', expires_at: '2099-01-01T10:00:00Z' });
const ALL = [COUPON, item(52, 'מתכון לדוגמה', 11), item(53, 'טיפ לדוגמה', 2)];

async function mock(page: Page, items: object[] = ALL) {          // המסד, עם הסינונים שהמסכים משתמשים בהם
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
  await page.route('**/rest/v1/items**', (r) => {
    const q = new URL(r.request().url()).searchParams, c = q.get('corner_id'), one = q.get('id');
    const list = (items as typeof ALL).filter((i) => (!c || c.includes(i.corner_id)) && (!one || one.includes(i.id)) && (!q.get('coupon_code') || 'coupon_code' in i) && q.get('kind') !== 'eq.video');
    return r.fulfill({ json: list });
  });
}

test('קופון נמצא רק בפינה שלו (לא בבית), ולחיצה מעתיקה את הקוד', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } }); });
  await mock(page);
  await page.goto('./#/');
  const corner = page.getByRole('navigation', { name: 'פינות' }).getByRole('link', { name: /קופונים/ });
  await expect(corner).toBeVisible();
  await expect(page.locator('.coupon')).toHaveCount(0);            // שום דבר לא חורג מהקטגוריה
  await corner.click();
  await page.getByRole('button', { name: 'להעתיק את הקוד NEHAMI10' }).click();
  await expect(page.locator('.coupon .coupon-code')).toContainText('הועתק');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe('NEHAMI10');
  await expect(page).toHaveURL(new RegExp(`#/c/${id(4)}$`));      // "להעתיק" רק מעתיק – נשארים בפינה
  await page.locator('.coupon-title').click();                    // ומשם לפרטים
  await expect(page).toHaveURL(new RegExp(`#/i/${COUPON.id}$`));
  await expect(page.locator('.coupon .coupon-code')).toContainText('NEHAMI10');
});

test('לחיצה על כרטיס הקופון (לא על הכפתורים) פותחת את הקופון הזה; "לשתף" רק משתף', async ({ page }) => { // בקשה 23.12
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: async () => { (window as unknown as { shared: number }).shared = 1; } }); }); // חלון שיתוף מדומה
  await mock(page);
  await page.goto(`./#/c/${id(4)}`);
  await page.getByRole('button', { name: 'לשתף את הקופון: חנות לדוגמה' }).click();
  expect(await page.evaluate(() => (window as unknown as { shared: number }).shared)).toBe(1); // שיתף
  await expect(page).toHaveURL(new RegExp(`#/c/${id(4)}$`));      // ולא עבר מסך
  await page.locator('.coupon .coupon-deal').click();             // לחיצה על ההנחה – כלומר על הכרטיס עצמו
  await expect(page).toHaveURL(new RegExp(`#/i/${COUPON.id}$`));  // נפתח הקופון הספציפי
  await expect(page.locator('.coupon .coupon-code')).toContainText('NEHAMI10');
});

test('פינת הקופונים: כולם באותו סדר, מי שנגמר קודם ראשון, ומה שנגמר לא מוצג', async ({ page }) => {
  const c = (n: number, store: string, end: string | null) => item(n, `${store} – הנחה`, 4, { coupon_code: `K${n}`, coupon_store: store, coupon_deal: '10% הנחה', url: 'https://example.com/', expires_at: end });
  await mock(page, [c(61, 'בלי תאריך', null), c(62, 'מאוחר', '2099-05-01T10:00:00Z'), c(63, 'נגמר', '2020-01-01T10:00:00Z'), COUPON]);
  await page.goto(`./#/c/${id(4)}`);
  await expect(page.locator('a.coupon-title')).toHaveText(['חנות לדוגמה', 'מאוחר', 'בלי תאריך']);
  await expect(page.locator('a.card')).toHaveCount(0);             // לא פעמיים
  const first = page.locator('.coupon').first();
  await expect(first).toContainText(/חנות לדוגמה.*10% הנחה.*בתוקף עד.*לחנות.*NEHAMI10/s); // הסדר בתוך הקופון
  await expect(first.getByRole('link', { name: 'לחנות: חנות לדוגמה' })).toHaveAttribute('href', 'https://example.com/?utm_source=nechami&utm_medium=community-app&utm_campaign=coupon&utm_content=NEHAMI10'); // החנות רואה שהגיעו מנחמי
});

test('נחמית: בפנים יש טיפים ומתכונים; ומתכונים מציגה את פינות-המשנה בלי לשכפל את התוכן שלהן', async ({ page }) => {
  await mock(page);
  await page.goto(`./#/c/${id(3)}`);
  const tiles = page.getByRole('navigation', { name: 'פינות-משנה' });
  await expect(tiles.getByRole('link', { name: 'טיפים לניקיון וסדר' })).toBeVisible();
  await tiles.getByRole('link', { name: 'מתכונים קלים' }).click();
  await expect(page.locator('a.card')).toHaveText(/מתכון לדוגמה/);
  await page.goto(`./#/c/${id(1)}`);                              // הפינה הראשית
  await expect(tiles.getByRole('link')).toHaveText([/מתכונים של נחמית/, /מתכונים של נחמי/]);
  await expect(page.locator('a.card')).toHaveCount(0);            // מה שבתיקיות לא מוכפל בפינה הראשית
  await expect(page.getByText('עוד אין כאן תכנים')).toHaveCount(0); // ואין הודעת 'ריק' כשיש תיקיות
});

test('העלאה: בפינת קופונים מופיע שדה קוד, והוא נשמר', async ({ page }) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), uid = id(99);
  const s = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(s)]);
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'בדיקה' } : [{ role: 'admin', display_name: 'בדיקה' }] }));
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
  let sent: Record<string, unknown> = {};
  await page.route('**/rest/v1/items**', (r) => { if (r.request().method() !== 'POST') return r.fulfill({ json: [] }); sent = r.request().postDataJSON(); return r.fulfill({ status: 201, body: '' }); });
  await page.goto('./#/admin/upload');
  await expect(page.getByLabel(/קוד הקופון/)).toHaveCount(0);      // רק בפינת הקופונים
  await pickCorner(page, 'לאיזו פינה?', ['קופונים']);
  await expect(page.getByLabel('שם', { exact: true })).toHaveCount(0); // השם נבנה לבד
  await page.getByLabel('שם החנות').fill('חנות לדוגמה');
  await page.getByLabel(/קוד הקופון/).fill(' ABC20 ');
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByRole('alert')).toContainText('מה ההנחה');  // חסר שדה – לא עולה
  await page.getByLabel('מה ההנחה').fill('20% על הכול');
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByRole('status')).toContainText('עלה לקהילה');
  expect(sent).toMatchObject({ title: 'חנות לדוגמה – 20% על הכול', coupon_store: 'חנות לדוגמה', coupon_deal: '20% על הכול', coupon_code: 'ABC20', kind: 'text', status: 'published', corner_id: id(4) });
});

test('לשתף קופון: הודעה עם החנות, ההנחה, הקוד וקישור ישר לקופון', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: async (d: { text: string }) => { (window as unknown as { shared: string }).shared = d.text; } }); });
  await mock(page);
  await page.goto('./#/i/' + COUPON.id);
  await page.getByRole('button', { name: 'לשתף את הקופון: חנות לדוגמה' }).click();
  const text = await page.evaluate(() => (window as unknown as { shared: string }).shared);
  expect(text).toContain('חנות לדוגמה – 10% הנחה'); expect(text).toContain('NEHAMI10');
  expect(text).toMatch(new RegExp(`#/i/${COUPON.id}$`));                    // לוחצים → מגיעים ישר לקופון
});

test('קופון חדש: לוגו ששמור כבר לעסק נלקח לבד, ומספר וואטסאפ נהיה קישור לצ׳אט', async ({ page }) => {  // בקשה 15.12
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), uid = id(99);
  const s = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(s)]);
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'בדיקה' } : [{ role: 'admin', display_name: 'בדיקה' }] }));
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
  let sent: Record<string, unknown> = {};
  await page.route('**/rest/v1/items**', (r) => {                    // לוגו שמור לעסק "חנות ותיקה" בלבד
    if (r.request().method() === 'POST') { sent = r.request().postDataJSON(); return r.fulfill({ status: 201, body: '' }); }
    const q = new URL(r.request().url()).searchParams.get('coupon_store') ?? '';
    return r.fulfill({ json: q.includes('ותיקה') ? [{ thumb_path: 'old-logo.webp' }] : [] });
  });
  await page.goto('./#/admin/upload');
  await pickCorner(page, 'לאיזו פינה?', ['קופונים']);
  await expect(page.getByText('לבחירת סרטון')).toHaveCount(0);   // בקופון אין קובץ – רק לוגו
  await page.getByLabel('שם החנות').fill('חנות חדשה');
  await expect(page.getByText('אין עדיין לוגו לעסק הזה')).toBeVisible(); // אין לוגו → מבקשים
  await page.getByLabel('שם החנות').fill('חנות ותיקה');
  await expect(page.getByText('לקחנו את הלוגו ששמור לעסק הזה')).toBeVisible(); // יש → נלקח לבד
  await page.getByLabel(/לוואטסאפ של העסק/).fill('050-123 4567');
  await page.getByLabel('מה ההנחה').fill('10%');
  await page.getByLabel(/קוד הקופון/).fill('X10');
  await page.getByRole('button', { name: 'לפרסם בקהילה' }).click();
  await expect(page.getByRole('status')).toContainText('עלה לקהילה');
  expect(sent).toMatchObject({ coupon_store: 'חנות ותיקה', thumb_path: 'old-logo.webp', url: 'https://wa.me/972501234567' });
});

test('קופון עם וואטסאפ: כפתור לצ׳אט עם הודעה שהגיעו מנחמי, והלוגו מוצג', async ({ page }) => {
  const wa = item(71, 'עסק – הנחה', 4, { coupon_code: 'W5', coupon_store: 'עסק', coupon_deal: 'הנחה', url: 'https://wa.me/972501234567', thumb_path: 'logo.webp' });
  await mock(page, [wa]);
  await page.goto('./#/i/' + wa.id);
  await expect(page.getByRole('img', { name: 'הלוגו של עסק' })).toBeVisible();
  const href = await page.getByRole('link', { name: 'לוואטסאפ של עסק' }).getAttribute('href');
  expect(new URL(href!).searchParams.get('text')).toBe('היי, הגעתי דרך נחמי ברוינר (קוד: W5)');
});

test('קופון בתבנית (תמונה): בפינה רואים את הכרטיס המלא, ועדיין אפשר להעתיק את הקוד', async ({ page }) => { // בקשה 22.12
  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };   // הדפדפן מרשה
  const card = item(81, 'חנות בכרטיס – 10% הנחה (תבנית)', 4, { kind: 'image', storage_path: 'u/card.jpg', thumb_path: 'card-th.jpg', coupon_code: 'CARD10', coupon_store: 'חנות בכרטיס', coupon_deal: '10% הנחה' }); // קופון עם כרטיס
  await mock(page, [card, COUPON]);                                 // ועוד קופון רגיל, בלי תמונה
  await page.route('**/storage/v1/object/sign/**', (r) => r.request().method() === 'POST'   // הקישור החתום לכרטיס
    ? r.fulfill({ json: { signedURL: '/object/sign/media/u/card.jpg?token=t' }, headers: CORS }) : r.fulfill({ contentType: 'image/jpeg', headers: CORS, body: 'x' }));
  await page.goto(`./#/c/${id(4)}`);
  await expect(page.locator('.coupon', { hasText: 'CARD10' }).getByRole('img', { name: 'חנות בכרטיס – 10% הנחה' })).toBeAttached(); // הכרטיס המלא בתוך הקופון
  await expect(page.getByRole('button', { name: 'להעתיק את הקוד CARD10' })).toBeVisible(); // והקוד עדיין להעתקה
  await expect(page.getByRole('img', { name: 'הלוגו של חנות בכרטיס' })).toHaveCount(0); // בלי לוגו קטן כפול
  await expect(page.getByRole('button', { name: 'להעתיק את הקוד NEHAMI10' })).toBeVisible(); // הקופון הרגיל – כמו קודם
});
