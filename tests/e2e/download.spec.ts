// הורדת סרטונים – רק להנהלה (בקשת נחמי, 14.12). הקהל והעורכים צופים בלבד, גם אם פעם סומן "מותר להוריד" (allow_download).
// הכול מדומה בדפדפן: שום דבר לא נכתב במסד, והסרטון לא מורד באמת.
import { test, expect, REST } from './fixtures';
import type { Page, Route } from '@playwright/test';

const UID = '00000000-0000-4000-8000-000000000abc', ID = '00000000-0000-4000-8000-000000000001';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const ITEM = { id: ID, corner_id: null, title: 'סרטון בדיקה', kind: 'video', status: 'published', source: 'upload', storage_path: 'x/a.mp4', allow_download: true,
  created_at: '2026-12-10T08:00:00Z', updated_at: '2026-12-10T08:00:00Z', published_at: '2026-12-10T08:00:00Z', published_to: [] };
const reply = (r: Route, row: object) => r.fulfill({ status: 200, contentType: 'application/json',
  body: JSON.stringify((r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? row : [row]) });

async function open(page: Page, role?: 'admin' | 'editor', asPublic = false) { // פותח סרטון כקהל / עורך / מנהלת
  if (role) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(SESSION)]);
  if (asPublic) await page.addInitScript(() => localStorage.setItem('nm2:asPublic', '1'));
  await page.route('**/rest/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/rest/v1/staff**', (r) => reply(r, { role, display_name: 'בדיקה' }));
  await page.route('**/rest/v1/items**', (r) => reply(r, ITEM));
  await page.route('**/storage/v1/object/sign/**', (r) => r.request().method() === 'POST'
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ signedURL: '/object/sign/media/x/a.mp4?token=t' }) })
    : r.fulfill({ contentType: 'video/mp4', headers: { 'Content-Length': '4' }, body: 'test' }));
  await page.goto(`./#/i/${ID}`);
  await expect(page.locator('video.viewer')).toBeVisible();
}

for (const [who, role, asPublic] of [['קהל', undefined, false], ['עורך', 'editor', false], ['מנהלת במצב "כמו הקהל"', 'admin', true]] as const) {
  test(`${who}: אין הורדה – לא כפתור, לא בתפריט הנגן ולא בלחיצה ארוכה`, async ({ page }) => {
    await open(page, role, asPublic);
    const player = page.locator('video.viewer');
    await expect(player).toHaveAttribute('controlslist', 'nodownload');
    const blocked = await player.evaluate((v) => !v.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    expect(blocked, 'תפריט "שמירה בשם" חסום').toBe(true);
    await expect(page.getByRole('button', { name: 'לשתף', exact: true })).toBeVisible(); // שיתוף קישור נשאר
    await page.waitForTimeout(800);
    await expect(page.getByRole('button', { name: /לשמור בטלפון|לשתף לסטטוס/ })).toHaveCount(0);
  });
}

test('מנהלת: "לשמור בטלפון" ו"לשתף לסטטוס" על הסרטון עצמו', async ({ page }) => {
  await open(page, 'admin');
  await expect(page.locator('video.viewer')).not.toHaveAttribute('controlslist', /nodownload/);
  await expect(page.getByRole('button', { name: /לשתף לסטטוס/ })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /לשמור בטלפון/ }).click()]); // לחיצה אחת, והקובץ נשמר
  expect(file.suggestedFilename()).toBe('סרטון בדיקה.mp4');
  await expect(page.getByText(/נשמר ✓/)).toBeVisible();
});
