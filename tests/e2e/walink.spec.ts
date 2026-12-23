// בדיקות "קישור לסטטוס": הצוות מייצר קישור תקין, ומסך המעבר (#/go) מעביר לוואטסאפ רק ליעד בטוח. בדפדפן בלבד, בלי כתיבה.
import { test, expect, REST } from './fixtures';                                // כלים משותפים
import type { Page, Route } from '@playwright/test';

const UID = '00000000-0000-4000-8000-000000000abd';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const ok = (r: Route, body: unknown) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const ITEM = { id: '22222222-3333-4444-8555-666666666666', title: 'פרסום של משה', kind: 'image' };

async function staff(page: Page) {                                             // "מחובר" כעורך + מסד מדומה
  const ref = new URL(REST).hostname.split('.')[0];
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify(SESSION)]);
  await page.route('**/rest/v1/**', (r) => {
    const path = new URL(r.request().url()).pathname.replace(/^.*\/rest\/v1\//, '');
    if (path === 'staff') return ok(r, r.request().headers()['accept']?.includes('vnd.pgrst.object') ? { role: 'editor', display_name: 'משה' } : [{ role: 'editor' }]);
    if (path === 'items') return ok(r, [ITEM]);
    return ok(r, []);
  });
}

test.describe('קישור לסטטוס – יצירה', () => {
  test('מספר ישראלי → קישור wa.me בינלאומי, עם קישור לפרסום שנבחר', async ({ page }) => {
    await staff(page);
    await page.goto('#/admin/wa-link');
    await expect(page.getByText(/נפתח לו צ'אט עם המספר הזה/)).toBeVisible();     // הסבר פשוט: מה הקישור עושה
    await expect(page.getByRole('textbox', { name: /מספר וואטסאפ/ })).toHaveAttribute('placeholder', 'למשל 050-1234567'); // דוגמה בשדה
    await page.getByRole('textbox', { name: /מספר וואטסאפ/ }).fill('050-1234567');
    await page.getByRole('combobox').selectOption({ label: 'פרסום של משה' });   // לקשר לפרסום (לספירה)
    const link = page.locator('.body-text');
    await expect(link).toContainText('972501234567');                           // 0 הוחלף ב-972 (היעד מקודד בכתובת)
    await expect(link).toContainText(`i=${ITEM.id}`);                            // קושר לפרסום
    await expect(link).toContainText('#/go?');                                   // עובר דרך מסך המעבר
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: /להעתיק את הקישור/ }).click();
    await expect(page.getByText('הקישור הועתק ✓')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(decodeURIComponent(copied)).toContain('wa.me/972501234567');          // אחרי פענוח – קישור וואטסאפ מלא
  });

  test('קלט לא-וואטסאפ → הודעת שגיאה, בלי קישור', async ({ page }) => {
    await staff(page);
    await page.goto('#/admin/wa-link');
    await page.getByRole('textbox', { name: /מספר וואטסאפ/ }).fill('https://example.com/evil'); // לא וואטסאפ
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('.body-text')).toHaveCount(0);                     // לא נוצר קישור
  });
});

test('קישור להורדת האפליקציה: מוצג ומועתק (#/install)', async ({ page }) => {
  await staff(page);
  await page.goto('#/admin/wa-link');
  await expect(page.locator('.install-link')).toContainText('#/install');      // הקישור מוכן מיד
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: /להעתיק את קישור ההורדה/ }).click();
  await expect(page.getByText('קישור ההורדה הועתק ✓')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#\/install$/); // בדיוק הקישור
});

test.describe('מסך מעבר #/go', () => {
  test('יעד וואטסאפ בטוח → מעביר לשם', async ({ page }) => {
    await page.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'WA' })); // "וואטסאפ" מדומה
    await page.goto('#/go?to=' + encodeURIComponent('https://wa.me/972501234567') + '&i=abc');
    await expect.poll(() => page.url()).toContain('wa.me/972501234567');         // באמת הועבר
  });

  test('יעד לא בטוח → לא מעביר, מודיע שהקישור לא תקין', async ({ page }) => {
    let went = false;
    await page.route('https://evil.example.com/**', (r) => { went = true; return r.fulfill({ status: 200, body: 'x' }); });
    await page.goto('#/go?to=' + encodeURIComponent('https://evil.example.com/x'));
    await expect(page.getByText('הקישור לא תקין')).toBeVisible();                 // הודעה
    expect(went, 'לא ניגשים ליעד לא-וואטסאפ').toBe(false);                        // לא יצאה בקשה לשם
  });
});
