// בדיקות "🔔 לקבל התראה כשעולה משהו חדש" במסך הבית.
// הדפדפן של הבדיקה לא יכול להירשם באמת אצל גוגל, לכן "הרישום" של הטלפון מדומה, וכך גם הפונקציה בשרת. שום דבר לא נכתב.
import { test, expect } from './fixtures';                                      // כלים משותפים
import type { Page } from '@playwright/test';                                    // תיאור דף

const KEY = 'BAdL0oOnoNUdjFGmGqrNOD1pB-aUC_ThlhVRah360d0BGen9U4xAzOeaebvJIdsr9Tn3fr2_SyRZTmXEYgbBNm4'; // מפתח ציבורי (אמיתי – ציבורי בכל מקרה)
const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint', expirationTime: null, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }; // "הטלפון"

async function fakePhone(page: Page, permission: 'default' | 'denied' = 'default') { // טלפון מדומה: הרשאה + רישום
  await page.addInitScript(([perm, sub]) => {
    let p = perm as NotificationPermission, current: unknown = null;           // מצב ההרשאה והרישום
    Object.defineProperty(Notification, 'permission', { get: () => p });
    Notification.requestPermission = async () => { if (p === 'default') p = 'granted'; return p; }; // "לאפשר" נלחץ
    const fakeSub = { ...(sub as object), toJSON: () => sub, unsubscribe: async () => { current = null; return true; } };
    const pm = { getSubscription: async () => current, subscribe: async (o: { applicationServerKey: Uint8Array }) => { (window as unknown as { __key: number }).__key = o.applicationServerKey.length; current = fakeSub; return fakeSub; } };
    const reg = { pushManager: pm };
    Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null } });
  }, [permission, SUB] as const);
  const calls: { action: string; sub?: unknown }[] = [];                       // מה נשלח לשרת
  await page.route('**/functions/v1/push', async (r) => {                       // הפונקציה בשרת – מדומה
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const b = r.request().postDataJSON(); calls.push(b);
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(b.action === 'key' ? { key: KEY } : { ok: true }) });
  });
  await page.goto('./#/');
  return calls;
}

test.describe('התראות לטלפון', () => {
  test('הרשמה: אישור → נשמר בשרת → "פעילות"; ביטול → חזרה לכפתור', async ({ page }) => {
    const calls = await fakePhone(page);
    await page.getByRole('button', { name: /לקבל התראה כשעולה משהו חדש/ }).click();
    await expect(page.getByText('ההתראות פעילות בטלפון הזה')).toBeVisible();
    expect(calls.map((c) => c.action)).toEqual(['key', 'subscribe']);           // מפתח, ואז רישום
    expect(calls[1].sub).toEqual(SUB);                                           // בדיוק מה שהטלפון נתן
    expect(await page.evaluate(() => (window as unknown as { __key: number }).__key)).toBe(65); // המפתח הומר נכון (65 בתים)
    await page.getByRole('button', { name: 'לבטל' }).click();
    await expect(page.getByRole('button', { name: /לקבל התראה/ })).toBeVisible();
    expect(calls.at(-1)).toEqual({ action: 'unsubscribe', sub: { endpoint: SUB.endpoint } });
  });

  test('התראות חסומות בטלפון → הסבר, בלי כפתור', async ({ page }) => {
    await fakePhone(page, 'denied');
    await expect(page.getByText('ההתראות חסומות בטלפון הזה')).toBeVisible();
    await expect(page.getByRole('button', { name: /לקבל התראה/ })).toHaveCount(0);
  });

  test('אייפון בדפדפן (לא מהמסך הבית) → הסבר "הוספה למסך הבית"', async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.route('**/rest/v1/rpc/track**', (r) => r.fulfill({ status: 204 })); // לא סופרים כניסה
    await page.addInitScript(() => { delete (window as unknown as { PushManager?: unknown }).PushManager; }); // כמו ספארי באייפון בלי התקנה
    await page.goto('http://localhost:5311/nechami-app/#/');
    await expect(page.getByText('הוספה למסך הבית')).toBeVisible();
    await ctx.close();
  });
});
