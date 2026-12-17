// בדיקות "סיכום שבועי" (נחמי): מרכז נכון כניסות השבוע מול שבוע שעבר, פריטים חדשים, בקשות והכי-נצפים, ומכין הודעה להעתקה.
// הכול בדפדפן: כניסה מדומה (טוקן מזויף) + מסד מדומה. שום בקשה אמיתית, שום כתיבה.
import { test, expect, REST } from './fixtures';                                // כלים משותפים
import type { Page, Route } from '@playwright/test';                           // תיאורי דף ובקשה

const UID = '00000000-0000-4000-8000-000000000abd';                           // משתמש מדומה
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); // קידוד JWT
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const ok = (r: Route, body: unknown, headers: Record<string, string> = {}) =>  // תשובה מדומה
  r.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) });

const ilDay = (off: number) => {                                               // תאריך בישראל לפני X ימים (כמו בקוד)
  const [y, m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - off)).toISOString().slice(0, 10);
};
const V1 = '11111111-1111-4111-8111-111111111111', V2 = '22222222-2222-4222-8222-222222222222'; // שני פריטים נצפים

async function open(page: Page, data: {                                        // פותח את הסיכום עם נתונים מדומים
  daily?: { day: string; item_id: string | null; opens: number }[]; newItems?: object[]; reqCount?: number; names?: object[];
}) {
  const ref = new URL(REST).hostname.split('.')[0];                           // מזהה הפרויקט
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify(SESSION)]); // "מחוברת"
  await page.route('**/rest/v1/**', async (r) => {
    const url = new URL(r.request().url()), path = url.pathname.replace(/^.*\/rest\/v1\//, ''), qs = url.search; // טבלה + שאילתה
    if (path === 'staff') return ok(r, r.request().headers()['accept']?.includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'נחמי', can_crm: true } : [{ role: 'admin' }]);
    if (path === 'daily_stats') return ok(r, data.daily ?? []);
    if (path === 'requests') return ok(r, [], { 'content-range': `0-0/${data.reqCount ?? 0}`, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' }); // ספירה בלבד; הדפדפן קורא את הכותרת רק אם היא נחשפת (CORS)
    if (path === 'items') return ok(r, qs.includes('id=in.') ? (data.names ?? []) : (data.newItems ?? [])); // שמות הנצפים / החדשים
    return ok(r, []);
  });
  await page.goto('#/admin/weekly');
}

test.describe('סיכום שבועי', () => {
  test('מרכז כניסות, פריטים חדשים, בקשות והכי-נצפים – ומכין הודעה', async ({ page }) => {
    await open(page, {
      daily: [
        { day: ilDay(1), item_id: null, opens: 40 }, { day: ilDay(3), item_id: null, opens: 60 },   // השבוע: 100 כניסות
        { day: ilDay(9), item_id: null, opens: 30 },                                                 // שבוע שעבר: 30
        { day: ilDay(2), item_id: V1, opens: 12 }, { day: ilDay(4), item_id: V2, opens: 5 },         // צפיות השבוע
        { day: ilDay(10), item_id: V1, opens: 99 },                                                  // צפייה בשבוע שעבר – לא נספרת בהכי-נצפים
      ],
      newItems: [{ id: 'n1', title: 'מתכון חדש', kind: 'video' }, { id: 'n2', title: 'טיפ', kind: 'text' }],
      reqCount: 4,
      names: [{ id: V1, title: 'סרטון א' }, { id: V2, title: 'סרטון ב' }],
    });
    await expect(page.locator('.kpis b').first()).toHaveText('100');           // כניסות השבוע
    const k = page.locator('.kpis b');
    await expect(k.nth(1)).toHaveText('2');                                    // פריטים חדשים
    await expect(k.nth(2)).toHaveText('4');                                    // בקשות
    await expect(page.getByText('70 כניסות יותר מהשבוע שעבר')).toBeVisible();   // 100 מול 30
    await expect(page.locator('main').getByText('מתכון חדש')).toBeVisible();                    // רשימת החדשים
    const top = page.locator('ol.top li');
    await expect(top).toHaveCount(2);
    await expect(top.first()).toContainText('סרטון א');                         // הכי נצפה (12)
    await expect(top.first()).toContainText('12');

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']); // כדי לבדוק העתקה
    await page.getByRole('button', { name: /להעתיק את הסיכום/ }).click();
    await expect(page.getByText('הסיכום הועתק ✓')).toBeVisible();              // אישור
    const text = await page.evaluate(() => navigator.clipboard.readText());    // מה הועתק
    expect(text).toContain('100 כניסות');
    expect(text).toContain('🔥 הכי נצפו השבוע:');
    expect(text).toContain('1. סרטון א – 12 צפיות');
  });

  test('שבוע שקט: הודעה מתאימה, בלי פאניקה', async ({ page }) => {
    await open(page, {});                                                       // אין נתונים
    await expect(page.getByText('שבוע שקט')).toBeVisible();
    await expect(page.locator('.kpis b').first()).toHaveText('0');
  });
});
