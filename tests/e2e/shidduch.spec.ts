// פינת שידוכים (בקשת נחמי, 14.12): דף עם פרטים על הרקע הקבוע, והדפים הקבועים (📌) ראשונים בספרייה. הכול מדומה.
import { test, expect, REST } from './fixtures';
import type { Page, Route } from '@playwright/test';

const UID = '00000000-0000-4000-8000-000000000abc', CORNER = '00000000-0000-4000-8000-000000000c01';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const json = (r: Route, body: unknown) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

async function admin(page: Page, items: object[] = []) {          // נחמי מחוברת, המסד מדומה
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(SESSION)]);
  await page.route('**/rest/v1/**', (r) => json(r, []));
  await page.route('**/rest/v1/staff**', (r) => { const row = { role: 'admin', display_name: 'בדיקה' }; return json(r, (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? row : [row]); });
  await page.route('**/rest/v1/corners**', (r) => json(r, [{ id: CORNER, title: 'שידוכים', icon: '💍', sort: 3, parent_id: null }]));
  await page.route('**/rest/v1/items**', (r) => json(r, items));
}
const item = (n: number, title: string) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, corner_id: CORNER, title, kind: 'image', status: 'draft', source: 'upload',
  created_at: `2026-12-1${n}T08:00:00Z`, updated_at: `2026-12-1${n}T08:00:00Z`, published_at: null, published_to: [] });

test('דף שידוך: טופס ריק לא נשלח, ועם פרטים התמונה נבנית על הרקע', async ({ page }) => {
  await admin(page);
  await page.goto('studio/#shidduchim');
  await expect(page.locator('#adsView')).toBeVisible();          // נפתח ישר על השידוכים
  await expect(page.locator('label[for="title"]')).toHaveText('שם מלא');
  await expect(page.locator('#out')).toHaveAttribute('src', /^blob:/);
  await page.locator('#share').click();
  await expect(page.locator('#status')).toHaveText('קודם כותבים שם ופרטים');
  const empty = await page.locator('#out').getAttribute('src');
  await page.fill('#title', 'פלוני אלמוני');
  await page.fill('#text', 'גיל 23, לומד בישיבה.\nממשפחה חמה.');
  await page.fill('#phone', '050-0000000');
  await expect(page.locator('#out')).not.toHaveAttribute('src', empty!);
  await page.waitForTimeout(500);
  const gold = await page.locator('#out').evaluate(async (i: HTMLImageElement) => { // הרקע באמת צויר: זהב למעלה, סגול למטה
    await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
    const x = c.getContext('2d')!; x.drawImage(i, 0, 0); return [c.width, c.height, ...x.getImageData(540, 20, 1, 1).data.slice(0, 3)]; });
  expect(gold.slice(0, 2)).toEqual([1080, 1920]);
  expect(gold[2]).toBeGreaterThan(180); expect(gold[4]).toBeLessThan(170);
  if (process.env.SHOT) { const u = await page.locator('#out').evaluate(async (i: HTMLImageElement) => { const b = await (await fetch(i.src)).blob(); return await new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(b); }); });
    (await import('node:fs')).writeFileSync(process.env.SHOT, Buffer.from(u.split(',')[1], 'base64')); } // לבדיקה בעין
  await page.locator('#share').click();
  await expect(page.locator('#status')).not.toHaveText('קודם כותבים שם ופרטים');
});

test('מדור אחר נשאר כמו שהיה', async ({ page }) => {
  await admin(page);
  await page.goto('studio/#shidduchim');
  await page.locator('#sections .sec', { hasText: 'השבת אבידה' }).click();
  await expect(page.locator('label[for="title"]')).toHaveText('כותרת (לא חובה)');
  await expect(page.locator('#shPages')).toBeHidden();
});

test('ספרייה: חיפוש שידוכים מראה את הדפים הקבועים ראשונים ואת הכפתור לתבנית', async ({ page }) => {
  await admin(page, [item(4, 'שידוך לבחור 14.12'), item(3, '📌 שידוכים 2: לפני שמתקשרים'), item(2, '📌 שידוכים 1: מה שולחים אליי')]);
  await page.goto('#/admin/library?q=שידוכים');
  await expect(page.getByRole('link', { name: /להכין דף שידוך/ })).toHaveAttribute('href', /studio\/#shidduchim$/);
  await expect(page.locator('.row:not(.fhit) b').first()).toHaveText('📌 שידוכים 1: מה שולחים אליי');
  await page.getByRole('searchbox').fill('שידו');
  await expect(page.locator('.row:not(.fhit) .r-text > b')).toHaveText(['📌 שידוכים 1: מה שולחים אליי', '📌 שידוכים 2: לפני שמתקשרים', 'שידוך לבחור 14.12']);
});
