// בדיקות מהירות: השרת המדומה איטי בכוונה (1.5 שניות לכל תשובה), והמסכים חייבים להיפתח בלי לחכות לו.
import { test, expect, REST } from './fixtures';                                // כלים משותפים
import type { Page, Route } from '@playwright/test';

const UID = '00000000-0000-4000-8000-000000000abf';                           // משתמשת מדומה
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const KEY = `sb-${new URL(REST).hostname.split('.')[0]}-auth-token`;
const ME = { role: 'admin', display_name: 'נחמי', can_crm: true };              // אני ברשימת הצוות
const SLOW = 1500, FAST = 700;                                                 // כמה השרת מתעכב / כמה מותר למסך
const ITEM = (id: string, title: string, status: string) => ({ id, title, status, kind: 'text', corner_id: null, updated_at: '2026-12-01T00:00:00Z' });
const REQ = { id: 'r1', kind: 'ad', name: 'שרה', phone: '0500000000', data: {}, status: 'new', created_at: '2026-12-01T00:00:00Z' };

async function slow(page: Page, known = true) {                                // מנהלת מחוברת מול שרת איטי
  let staffGone = false;
  await page.addInitScript(([k, v, u, s]) => { localStorage.setItem(k, v); if (s) localStorage.setItem(u, s); },
    [KEY, JSON.stringify(SESSION), 'nm2:staff:' + UID, known ? JSON.stringify({ uid: UID, role: 'admin', name: 'נחמי', crm: true }) : '']);
  await page.route('**/rest/v1/**', async (r: Route) => {
    await new Promise((ok) => setTimeout(ok, SLOW));                          // איטי בכוונה
    const u = new URL(r.request().url()), one = r.request().headers()['accept']?.includes('vnd.pgrst.object');
    const items = [ITEM('a', 'מפורסם אחד', 'published'), ITEM('b', 'ממתין אחד', 'pending_review')];
    const body = u.pathname.endsWith('/staff') ? (staffGone ? (one ? null : []) : one ? ME : [ME])
      : u.pathname.endsWith('/items') ? (u.search.includes('pending_review') ? [items[1]] : u.search.includes('status=eq.published') || u.search.includes('in.%28published%29') || u.search.includes('in.(published)') ? [items[0]] : items)
      : u.pathname.endsWith('/requests') ? [REQ] : [];
    await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }).catch(() => {});
  });
  return { fire: () => { staffGone = true; } };
}
const go = (page: Page, h: string) => page.evaluate((x) => { location.hash = x; }, h); // מעבר מסך בתוך האפליקציה

test('אחרי שהבית נטען, מסכי הניהול נפתחים מיד', async ({ page }) => {
  await slow(page);
  await page.goto('#/');
  await page.waitForTimeout(1200 + SLOW + 1800);                               // ההכנה ברקע הסתיימה
  await go(page, '#/admin/library');
  await expect(page.getByPlaceholder('🔍 חיפוש לפי שם')).toBeVisible({ timeout: FAST });
  await expect(page.locator('.corners.folders')).toBeVisible({ timeout: FAST });
  await page.getByRole('button', { name: 'מחכה', exact: true }).click();        // לשונית – מיד, מתוך מה שכבר יש
  await expect(page.getByRole('button', { name: 'בלי פינה, 1 פריטים' })).toBeVisible({ timeout: FAST });
  await go(page, '#/admin/review');
  await expect(page.getByText('ממתין אחד')).toBeVisible({ timeout: FAST });
  await go(page, '#/admin/requests');
  await expect(page.getByText('שרה')).toBeVisible({ timeout: FAST });
});

test('מי שהוסר מהצוות מועבר החוצה ברגע שהשרת עונה, למרות הזיכרון', async ({ page }) => {
  const s = await slow(page); s.fire();
  await page.goto('#/admin/library');
  await expect(page).toHaveURL(/#\/login/, { timeout: 6000 });
});
