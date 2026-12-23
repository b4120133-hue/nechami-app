// בדיקות מסך "מחכה לאישור": ההחלטה של נחמי וההערה שלה נשלחות כפעולה אחת (review_item), ואם היא נכשלת – לא נשמר כלום חלקית.
// הכול בדפדפן בלבד: כניסה מדומה (טוקן מזויף) ותשובות מדומות למסד – שום בקשה לא מגיעה לשרת האמיתי, ושום דבר לא נכתב.
import { test, expect, REST } from './fixtures';                                // כלים משותפים
import type { Page, Route } from '@playwright/test';                           // תיאורי דף ובקשה

const UID = '00000000-0000-4000-8000-000000000abd';                           // משתמש שלא קיים במסד
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); // קידוד JWT
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, // כמו ש-Supabase שומר
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
const ITEM = { id: '22222222-3333-4444-8555-666666666666', corner_id: null, title: 'סרטון לבדיקה', kind: 'text', body: 'טקסט', // פריט אחד שמחכה
  url: null, drive_file_id: null, storage_path: null, mime: null, thumb_path: null, status: 'pending_review', source: 'editor',
  created_by: UID, published_at: null, created_at: '2026-12-08T10:00:00Z', updated_at: '2026-12-08T10:00:00Z', expires_at: null,
  published_to: [], advertiser_id: null, size_bytes: null, duration_s: null };
const ok = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }); // תשובה מדומה

type Hit = { method: string; path: string; body: unknown };                    // כתיבה שנתפסה
async function setup(page: Page, rpc: (r: Route) => Promise<void>) {           // נחמי "מחוברת" + מסד מדומה
  const ref = new URL(REST).hostname.split('.')[0];                           // מזהה הפרויקט
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify(SESSION)]); // כניסה שמורה
  const writes: Hit[] = [];                                                    // כל כתיבה למסד
  await page.route('**/rest/v1/**', async (r) => {                            // כל המסד – מדומה
    const req = r.request(), url = new URL(req.url()), m = req.method();      // מה התבקש
    const path = url.pathname.replace(/^.*\/rest\/v1\//, '');                  // שם הטבלה / הפונקציה
    if (m !== 'GET' && m !== 'HEAD') writes.push({ method: m, path, body: (() => { try { return req.postDataJSON(); } catch { return null; } })() }); // נרשמת
    if (path === 'rpc/review_item') return rpc(r);                             // ההחלטה – לפי הבדיקה
    if (path === 'staff') return ok(r, (req.headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'נחמי', can_crm: true } : [{ role: 'admin' }]); // נחמי = מנהלת
    if (path === 'items') return ok(r, [ITEM]);                               // מה שמחכה לאישור
    return ok(r, []);                                                          // כל השאר – ריק
  });
  await page.route('**/functions/v1/push', async (r) => {                      // ההתראה לטלפונים – מדומה (לא נשלחת באמת)
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    writes.push({ method: 'POST', path: 'fn/push', body: r.request().postDataJSON() });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"sent":0}' });
  });
  await page.goto('#/admin/review');                                           // מסך האישור
  await page.getByRole('button', { name: /סרטון לבדיקה/ }).click();           // פותחים את הפריט
  return writes;
}

test.describe('אישור / החזרה לתיקון = פעולה אחת', () => {
  test('החזרה לתיקון: בקשה אחת ל-review_item עם ההחלטה וההערה, בלי עדכון נפרד ובלי הוספת הערה נפרדת', async ({ page }) => {
    const writes = await setup(page, (r) => ok(r, 'changes_requested'));      // המסד: הצליח
    await page.getByRole('button', { name: 'להחזיר לתיקון' }).click();         // מחזירה
    await page.getByLabel('מה לתקן?').fill('לקצר את הפתיחה');                  // ההערה
    await page.getByRole('button', { name: 'לשלוח לתיקון' }).click();          // שולחת
    await expect(page.getByRole('dialog')).toBeHidden();                       // החלון נסגר (נשמר)
    expect(writes.map((w) => w.path), 'רק פעולה אחת').toEqual(['rpc/review_item']); // לא items ולא reviews בנפרד
    expect(writes[0].body).toMatchObject({ p_item: ITEM.id, p_decision: 'changes', p_note: 'לקצר את הפתיחה' }); // ההחלטה וההערה יחד
  });

  test('אישור לקהילה: פעולה אחת עם היעדים', async ({ page }) => {
    const writes = await setup(page, (r) => ok(r, 'published'));              // המסד: הצליח
    await page.getByRole('button', { name: 'לאשר', exact: true }).click();               // מאשרת
    await expect(page.getByRole('dialog')).toBeHidden();                       // נסגר
    expect(writes[0].path).toBe('rpc/review_item');                            // פעולה אחת במסד
    expect(writes[0].body).toMatchObject({ p_decision: 'approved', p_publish_to: ['community'] }); // לקהילה
    await expect.poll(() => writes.map((w) => w.path)).toEqual(['rpc/review_item', 'fn/push']); // ואחריה – התראה לטלפונים
    expect(writes[1].body).toEqual({ action: 'notify', item: ITEM.id });       // על הפריט הזה
  });

  test('כשל במסד: הודעה שלא נשמר כלום, החלון נשאר פתוח, ואין ניסיון לשמור חלק', async ({ page }) => {
    const writes = await setup(page, (r) => ok(r, { code: '08006', message: 'connection failure' }, 503)); // המסד: נכשל
    await page.getByRole('button', { name: 'להחזיר לתיקון' }).click();
    await page.getByLabel('מה לתקן?').fill('הערה');
    await page.getByRole('button', { name: 'לשלוח לתיקון' }).click();
    await expect(page.getByRole('alert')).toContainText('לא נשמר (לא ההחלטה ולא ההערה)'); // הודעה ברורה
    await expect(page.getByRole('dialog')).toBeVisible();                      // אפשר לנסות שוב
    expect(writes.map((w) => w.path)).toEqual(['rpc/review_item']);            // לא נשלחה הערה בנפרד
  });

  test('לשמור רק אצלי: אישור בלי "הקהילה", ובלי התראה לטלפונים', async ({ page }) => {
    const writes = await setup(page, (r) => ok(r, 'draft'));                  // המסד: נשמר בספרייה
    await page.getByRole('button', { name: 'לשמור רק אצלי' }).click();      // שומרת אצלה
    await expect(page.getByRole('dialog')).toBeHidden();                       // נסגר
    expect(writes[0].body).toMatchObject({ p_decision: 'approved', p_publish_to: [] }); // לא לקהל
    await page.waitForTimeout(500);
    expect(writes.map((w) => w.path), 'אין התראה').toEqual(['rpc/review_item']); // לא נשלחה התראה
  });

  test('לזבל: הפריט עובר ל"הוסר" (אפשר להחזיר), בלי פרסום', async ({ page }) => {
    const writes = await setup(page, (r) => ok(r, 'x'));                      // לא אמור להיקרא
    await page.getByRole('button', { name: 'לזבל' }).click();              // לזבל
    await expect(page.getByRole('dialog')).toBeHidden();                       // נסגר
    expect(writes.map((w) => w.path)).toEqual(['items']);                      // רק עדכון הפריט
    expect(writes[0].body).toMatchObject({ status: 'archived' });              // הוסר (לא נמחק)
  });

  test('כבר טופל (מישהו אישר במקביל): ההודעה מהמסד מוצגת', async ({ page }) => {
    const writes = await setup(page, (r) => ok(r, { code: 'P0002', message: 'הפריט הזה כבר טופל או לא נמצא. מרעננים את המסך' }, 400)); // המסד: כבר טופל
    await page.getByRole('button', { name: 'לאשר', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('כבר טופל');           // ההודעה מהמסד
    await page.waitForTimeout(500);
    expect(writes.map((w) => w.path), 'לא פורסם → אין התראה').toEqual(['rpc/review_item']);
  });
});
