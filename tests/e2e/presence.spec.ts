// בדיקות "אנשים שונים וזמן שהייה": המסך לנחמי, ושמחוץ לאתר האמיתי לא נספר כלום.
import { test, expect, REST } from './fixtures';                                // כלים משותפים
import { existsSync } from 'node:fs';                                          // האם יש גרסה בנויה
import { join, extname } from 'node:path';                                     // נתיבים
import type { Page, Route } from '@playwright/test';

const UID = '00000000-0000-4000-8000-000000000abe';                           // משתמשת מדומה
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const ok = (r: Route, body: unknown) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const KEY = `sb-${new URL(REST).hostname.split('.')[0]}-auth-token`;          // המפתח של הכניסה
const VS = { people: { today: 3, week: 21, weekPrev: 9, month: 64, all: 180 }, avg: { today: 45, week: 135, month: null }, totalToday: 3700,
  freq: { once: 40, few: 19, many: 5 }, top: [{ visits: 14, seconds: 900 }, { visits: 6, seconds: null }] }; // סיכום מדומה

async function admin(page: Page, path: string, vs: unknown, series?: unknown) { // נכנסת כמנהלת עם נתונים מדומים
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(SESSION)]);
  await page.route('**/rest/v1/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p.endsWith('/staff')) return ok(r, r.request().headers()['accept']?.includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'נחמי', can_crm: true } : [{ role: 'admin' }]);
    if (p.endsWith('/rpc/visit_stats')) return vs ? ok(r, vs) : r.fulfill({ status: 500, body: '{}' });
    if (p.endsWith('/rpc/visit_series') && series) return ok(r, series);      // ימים, שעות והורדות
    return ok(r, []);
  });
  await page.goto(path);
}

test('"כמה נכנסו" מראה אנשים שונים, זמן וכמה חוזרים', async ({ page }) => {
  await admin(page, '#/admin/stats', VS);
  await expect(page.getByRole('heading', { name: 'אנשים שונים' })).toBeVisible();
  await expect(page.getByText('מההתחלה: 180 אנשים')).toBeVisible();
  await expect(page.getByText('2:15 דק׳')).toBeVisible();                      // 135 שניות
  await expect(page.getByText('סך הכול היום: 1:01 שע׳')).toBeVisible();         // 3700 שניות
  await expect(page.locator('ol.top li').first()).toContainText('14 כניסות');
  await expect(page.locator('ol.top li').nth(1)).not.toContainText('סך הכול');  // זמן לא ידוע → לא ממציאים
});

test('הסיכום החדש נכשל → שאר המסך ממשיך לעבוד', async ({ page }) => {
  await admin(page, '#/admin/stats', null);
  await expect(page.getByRole('heading', { name: 'כניסות בכל יום' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'אנשים שונים' })).toHaveCount(0);
});

const ilDay = (back: number) => new Date(Date.now() - back * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // יום בישראל
const SERIES = {                                                               // סיכום ימים ושעות מדומה
  days: [{ day: ilDay(1), visits: 12, people: 9, installed: 2 }, { day: ilDay(0), visits: 7, people: 5, installed: 1 }],
  hours: Array.from({ length: 24 }, (_, h) => ({ hour: h, range: h === 20 ? 9 : h === 8 ? 4 : 0, today: h === 20 ? 3 : 0 })),
  installs: { all: 41, week: 6, today: 1, since: '2026-12-23T10:00:00Z' },
};

test('"כמה נכנסו": מספרים בקצרה, הורדות, גרף ימים וגרף שעות', async ({ page }) => {
  await admin(page, '#/admin/stats', VS, SERIES);
  await expect(page.getByRole('heading', { name: 'הורידו את האפליקציה' })).toBeVisible();
  await expect(page.locator('.st-tiles.three .st-tile').first()).toContainText('41');    // הורדות מההתחלה
  await expect(page.getByText(/סופרים מ-23\.12\.2026/)).toBeVisible();                 // מאיזה יום סופרים
  await expect(page.locator('.st-tiles .st-tile').first()).toContainText('7');           // כניסות היום
  await expect(page.getByRole('img', { name: /גרף כניסות לפי יום/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /הכי עמוס בין 20:00–21:00 \(9\)/ })).toBeVisible(); // השעה הכי עמוסה בטווח
  await page.getByRole('button', { name: 'היום', exact: true }).click();                 // רק היום
  await expect(page.getByRole('img', { name: /היום: 3 כניסות/ })).toBeVisible();
  await page.getByRole('button', { name: '30 יום' }).click();                            // טווח ארוך
  await expect(page.getByRole('img', { name: /30 הימים האחרונים: 19 כניסות/ })).toBeVisible();
});

test('הסיכום השבועי כולל אנשים שונים', async ({ page }) => {
  await admin(page, '#/admin/weekly', VS);
  await expect(page.getByText(/21 אנשים שונים השבוע/)).toBeVisible();
});

test('מחוץ לאתר האמיתי לא נספר כלום', async ({ page, guard }) => {
  await page.goto('#/');
  await page.waitForTimeout(1500);
  expect(guard.blocked.filter((u) => u.includes('/rpc/visit'))).toEqual([]);
});

// "האתר האמיתי" מדומה: הקבצים הבנויים מוגשים תחת הכתובת האמיתית, והספירה נלכדת ולא יוצאת לשרת.
async function real(page: Page) {
  const sent: { p_visit: string; p_visitor: string; p_seconds: number }[] = [];
  await page.route('https://b4120133-hue.github.io/**', (r) => {
    const rel = new URL(r.request().url()).pathname.replace(/^\/nechami-app\//, '') || 'index.html';
    const f = join('dist', rel);
    if (!existsSync(f)) return r.fulfill({ status: 404, body: '' });
    const type = ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' } as Record<string, string>)[extname(f)];
    return r.fulfill({ path: f, ...(type ? { contentType: type } : {}) });
  });
  await page.route('**/rest/v1/rpc/visit?**', (r) => { if (r.request().method() === 'POST') sent.push(r.request().postDataJSON()); return ok(r, null); });
  return sent;
}
const URL_REAL = 'https://b4120133-hue.github.io/nechami-app/';

test.describe('באתר האמיתי (מדומה)', () => {
  test.use({ serviceWorkers: 'block' });                                       // בלי מטמון בין בדיקות
  test.skip(!existsSync('dist/index.html'), 'אין גרסה בנויה');

  test('הקהל נספר: אותו טלפון, אותו ביקור ברענון, והזמן עולה', async ({ page }) => {
    const sent = await real(page);
    await page.clock.install();
    await page.goto(URL_REAL);
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    expect(sent[0].p_seconds).toBe(0);
    await page.clock.runFor(16_000);                                          // 16 שניות על המסך
    await expect.poll(() => Math.max(...sent.map((s) => s.p_seconds))).toBeGreaterThanOrEqual(14);
    const n = sent.length;
    await page.reload();
    await expect.poll(() => sent.length).toBeGreaterThan(n);
    expect(new Set(sent.map((s) => s.p_visitor)).size).toBe(1);               // אדם אחד
    expect(new Set(sent.map((s) => s.p_visit)).size).toBe(1);                 // ביקור אחד
    expect(sent.at(-1)!.p_seconds).toBeGreaterThanOrEqual(14);                // הזמן לא התאפס
  });

  test('צוות מחובר לא נספר', async ({ page }) => {
    const sent = await real(page);
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(SESSION)]);
    await page.goto(URL_REAL);
    await page.waitForTimeout(1500);
    expect(sent).toEqual([]);
  });
});
