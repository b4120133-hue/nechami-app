// בדיקות ההגרלה והגיבוי: הכול מדומה (המסד לא נכתב), בודקים את המסכים ואת הקישור האישי.
import { test, expect } from './fixtures';                       // כלים משותפים (כולל השומר שחוסם כתיבה)
import type { Page } from '@playwright/test';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const INFO = { open: true, title: 'הגרלה של הקהילה', prize: '1,000 ₪', rules: 'כללי ההגרלה', ends_at: null, per_signup: 1, per_friend: 10 };
async function fake(page: Page, info: object, calls: { fn: string; body: unknown }[] = []) { // פונקציות ההגרלה – מדומות
  await page.route('**/rest/v1/rpc/raffle_*', (r) => {
    const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const fn = new URL(q.url()).pathname.split('/').pop()!; calls.push({ fn, body: q.postDataJSON() });
    const out: Record<string, unknown> = { raffle_info: info, raffle_join: { code: 'abc1234' }, raffle_mine: { friends: 2, tickets: 21 } };
    return r.fulfill({ json: out[fn] ?? null, headers: CORS });
  });
}
const asApp = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); // כאילו נפתח מהאפליקציה המותקנת

test('הגרלה סגורה: הקהל רואה "עוד לא פתוחה" ואין טופס', async ({ page }) => {
  await fake(page, { ...INFO, open: false });
  await page.goto('#/raffle');
  await expect(page.getByText('ההגרלה עוד לא פתוחה')).toBeVisible();
  await expect(page.getByRole('button', { name: 'להירשם להגרלה' })).toHaveCount(0);
});

test('הגרלה פתוחה: נרשמים → מקבלים קישור אישי וכמה כרטיסים', async ({ page }) => {
  const calls: { fn: string; body: unknown }[] = [];
  await fake(page, INFO, calls); await asApp(page);              // מהאפליקציה
  await page.goto('#/raffle');
  await expect(page.getByText('1,000 ₪')).toBeVisible();
  await page.getByLabel('שם').fill('שרה כהן');
  await page.getByLabel(/טלפון/).fill('052-1234567');
  await page.getByRole('button', { name: 'להירשם להגרלה' }).click();
  const box = page.getByRole('region', { name: 'הקישור שלך' });
  await expect(box).toContainText('?r=abc1234');                  // הקישור האישי
  await expect(box).toContainText('21');                          // הכרטיסים
  const join = calls.find((c) => c.fn === 'raffle_join')!.body as Record<string, string>;
  expect(join.p_name).toBe('שרה כהן'); expect(join.p_phone).toBe('052-1234567'); expect(join.p_visitor).toBeTruthy();
  await page.reload();                                            // נכנסת שוב → רואה את הקישור בלי להירשם שוב
  await expect(page.getByRole('region', { name: 'הקישור שלך' })).toContainText('?r=abc1234');
});

test('הגרלה פתוחה בדפדפן: אין טופס, רק הורדת האפליקציה', async ({ page }) => {
  await fake(page, INFO);                                         // בלי asApp = דפדפן
  await page.goto('#/raffle');
  await expect(page.getByText('נרשמים להגרלה רק מתוך האפליקציה')).toBeVisible();
  await expect(page.getByRole('button', { name: 'להירשם להגרלה' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('open-after-install'))).toBe('/raffle'); // בפתיחה מהאפליקציה – ישר להגרלה
});

test('נכנסים דרך קישור אישי: הכתובת מתנקה מיד', async ({ page }) => {
  await fake(page, INFO);
  await page.goto('/?r=abc1234#/');
  await expect.poll(() => new URL(page.url()).searchParams.get('r')).toBeNull();
});

test('פינת "הגרלות": כניסה להגרלה כשהיא פתוחה, והודעת "תיפתח כאן" כשסגורה', async ({ page }) => {
  const CORNER = { id: '00000000-0000-4000-8000-0000000000aa', title: 'הגרלות', icon: '🎉', sort: 1, parent_id: null, is_public: true, keywords: [], drive_folder_id: null };
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: [CORNER], headers: CORS }));
  await page.route('**/rest/v1/items**', (r) => r.fulfill({ json: [], headers: CORS }));
  await fake(page, INFO); await asApp(page);                      // מהאפליקציה
  await page.goto('#/c/' + CORNER.id);
  await page.getByRole('link', { name: 'להשתתף בהגרלה ←' }).click();
  await expect(page.getByRole('button', { name: 'להירשם להגרלה' })).toBeVisible();
});

test('חלון הגרלה בכניסה הראשונה: מופיע פעם אחת, ומוביל להרשמה', async ({ page }) => {
  await fake(page, INFO); await asApp(page);                      // הגרלה פתוחה, מהאפליקציה
  await page.goto('#/');
  const pop = page.getByRole('dialog', { name: /הגרלה של הקהילה/ }); // החלון
  await expect(pop).toContainText('עוד 10 כרטיסים');               // ההסבר על השיתוף
  await pop.getByRole('button', { name: 'להשתתף בהגרלה ←' }).click();
  await expect(page.getByRole('button', { name: 'להירשם להגרלה' })).toBeVisible(); // הגיעה להרשמה
  await page.goto('#/'); await page.waitForTimeout(3000);         // חוזרת לבית
  await expect(page.getByRole('dialog', { name: /הגרלה/ })).toHaveCount(0); // לא קופץ שוב
});

test('חלון הגרלה: לא מופיע כשההגרלה סגורה', async ({ page }) => {
  await fake(page, { ...INFO, open: false });
  await page.goto('#/'); await page.waitForTimeout(3000);
  await expect(page.getByRole('dialog', { name: /הגרלה/ })).toHaveCount(0);
});

// ---------- תזכורת גיבוי ליודי ----------
import { REST } from './fixtures';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function staffAs(page: Page, name: string, runs: object[]) {   // מחובר כצוות (מדומה), עם רשימת גיבויים
  const UID = '00000000-0000-4000-8000-000000000ad1', JWT = `${b64({ alg: 'HS256' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
  const S = JSON.stringify({ access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, S]);
  await page.route('**/rest/v1/**', (r) => {
    const path = new URL(r.request().url()).pathname.replace(/^.*\/rest\/v1\//, '');
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (path === 'staff') return r.fulfill({ json: [{ role: 'admin', display_name: name, can_crm: true }], headers: CORS });
    if (path === 'backup_runs') return r.fulfill({ json: runs, headers: CORS });
    return r.fulfill({ json: [], headers: CORS });
  });
}

test('יודי נכנס ולא היה גיבוי → "צריך לגבות"; "אחר כך" → לא חוזר היום', async ({ page }) => {
  await staffAs(page, 'יודי', []);
  await page.goto('#/');
  const d = page.getByRole('dialog', { name: /צריך לגבות/ });
  await expect(d).toContainText('עוד לא היה גיבוי');
  await d.getByRole('button', { name: /אחר כך \(אזכיר מחר\)/ }).click();
  await expect(d).toHaveCount(0);
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /צריך לגבות/ })).toHaveCount(0);
});

test('גיבוי מלפני יומיים → אין תזכורת', async ({ page }) => {
  await staffAs(page, 'יודי', [{ at: new Date(Date.now() - 2 * 864e5).toISOString() }]);
  await page.goto('#/'); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.getByRole('dialog', { name: /צריך לגבות/ })).toHaveCount(0);
});

test('גיבוי ישן משבוע → "לגבות עכשיו" פותח את מסך הגיבוי', async ({ page }) => {
  await staffAs(page, 'יודי', [{ at: new Date(Date.now() - 9 * 864e5).toISOString() }]);
  await page.goto('#/');
  const d = page.getByRole('dialog', { name: /צריך לגבות/ });
  await expect(d).toContainText('לפני 9 ימים');
  await d.getByRole('button', { name: /לגבות עכשיו/ }).click();
  await expect(page).toHaveURL(/#\/admin\/backup/);
  await expect(page.getByRole('button', { name: /לגבות עכשיו/ })).toBeVisible();
});

test('יודי נכנס → "נא לשדרג" עם קישור לחיוב של Supabase; "שדרגתי" → לא חוזר', async ({ page }) => { // בקשת המפעיל 22.12
  await staffAs(page, 'יודי', [{ at: new Date().toISOString() }]);              // גיבוי טרי – רק הודעת השדרוג
  await page.goto('#/');
  const d = page.getByRole('dialog', { name: /נא לשדרג/ });
  await expect(d).toContainText('25$ לחודש');
  await expect(d.getByRole('link', { name: /לשדרוג/ })).toHaveAttribute('href', /supabase\.com\/dashboard\/project\/.+\/billing/);
  await d.getByRole('button', { name: /שדרגתי/ }).click();
  await expect(d).toHaveCount(0);
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog', { name: /נא לשדרג/ })).toHaveCount(0);
});
