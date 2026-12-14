// בדיקות הלב ("אהבתי") והשלמת הלקוחות החסרים. הכול מדומה – שום כתיבה אמיתית.
import { test, expect, REST, getPublishedAnon } from './fixtures';              // כלים משותפים
import type { Page } from '@playwright/test';

const UID = '00000000-0000-4000-8000-000000000ac0';                           // משתמשת מדומה
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
const SESSION = JSON.stringify({ access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
const KEY = `sb-${new URL(REST).hostname.split('.')[0]}-auth-token`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' };

test('לב: נדלק מיד, נזכר ברענון, ואפשר לבטל', async ({ page, request, guard }) => {
  const [item] = await getPublishedAnon(request);
  await page.route('**/rpc/like_counts**', (r) => r.fulfill({ json: { [item.id]: 7 }, headers: CORS }));
  await page.goto(`#/i/${item.id}`);
  const b = page.getByRole('button', { name: /אהבתי/ });
  await expect(b).toContainText('7');
  await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await expect(b).toContainText('8');
  await page.reload();
  await expect(b).toHaveAttribute('aria-pressed', 'true');                     // הטלפון זוכר
  await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'false');
  expect(guard.blocked.filter((u) => u.includes('like_item'))).toEqual([]);    // מאתר בדיקה לא נשלח כלום
});

async function staff(page: Page, o: { phone?: boolean; up?: boolean; crm?: boolean; name?: string; has?: boolean }) { // מורשית ללקוחות, מסד ריק
  const saved = new Map<string, unknown>(o.has ? [['customers/קיים', {}]] : []);
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: [{ role: o.crm === false ? 'editor' : 'admin', can_crm: o.crm !== false, display_name: o.name ?? 'נחמי' }], headers: CORS }));
  await page.route('**/rest/v1/crm_docs**', (r) => {
    const q = r.request();
    if (q.method() === 'HEAD') return r.fulfill({ status: 200, headers: { ...CORS, 'content-range': `*/${[...saved.keys()].filter((k) => k.startsWith('customers/')).length}` } });
    if (q.method() !== 'POST') return r.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': '*' } });
    if (o.up === false) return r.abort('internetdisconnected');
    expect(q.headers()['prefer']).toContain('resolution=ignore-duplicates');  // לא דורסים קיים
    const rows = q.postDataJSON() as { col: string; id: string; doc: unknown }[];
    rows.forEach((x) => saved.set(`${x.col}/${x.id}`, x.doc));
    return r.fulfill({ status: 201, json: rows.map((x) => ({ id: x.id })), headers: CORS });
  });
  await page.goto('manifest.webmanifest');
  await page.evaluate(([k, v, phone]) => new Promise<void>((ok) => {
    localStorage.setItem(k as string, v as string);
    if (!phone) return ok();
    const r = indexedDB.open('nechami-crm', 1);                                // טלפון עם האפליקציה הישנה
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      s.put([{ id: 'c1', name: 'לקוחה' }, { id: 'demo_1', name: 'דוגמה' }], 'crm_customers'); s.put([{ id: 'o1', customerId: 'c1' }], 'crm_orders');
      t.oncomplete = () => { r.result.close(); ok(); }; };
  }), [KEY, SESSION, !!o.phone] as const);
  await page.goto('./#/');
  return saved;
}
const marked = (page: Page) => page.evaluate(() => localStorage.getItem('crm_sb_migrated'));

test('לקוחות ששמורים בטלפון: מציע, ומעביר רק אחרי לחיצה', async ({ page }) => {
  const saved = await staff(page, { phone: true });
  await expect(page.getByText(/שמורים 1 לקוחות ו-1 הזמנות/)).toBeVisible();
  expect(saved.size).toBe(0);
  await page.getByRole('button', { name: 'להעביר', exact: true }).click();
  await expect(page.getByText(/הלקוחות כאן ✓/)).toBeVisible();
  expect([...saved.keys()].sort()).toEqual(['customers/c1', 'orders/o1']);     // בלי הדוגמה
  expect(await marked(page)).not.toBeNull();
});

test('אין אינטרנט באמצע: אומר, לא מסמן, ואפשר שוב', async ({ page }) => {
  await staff(page, { phone: true, up: false });
  await page.getByRole('button', { name: 'להעביר', exact: true }).click();
  await expect(page.getByText(/ההעברה נעצרה באמצע/)).toBeVisible({ timeout: 15000 });
  expect(await marked(page)).toBeNull();
  await expect(page.getByRole('button', { name: 'להעביר', exact: true })).toBeEnabled();
});

test('אין לקוחות בשום מקום: מבקש קובץ גיבוי וקולט אותו', async ({ page }) => {
  const saved = await staff(page, {});
  await expect(page.getByText('חסרים כאן הלקוחות')).toBeVisible();
  const pick = page.getByLabel('קובץ גיבוי', { exact: true });
  await pick.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByText(/זה לא קובץ הגיבוי/)).toBeVisible();              // קובץ לא נכון
  await pick.setInputFiles({ name: 'גיבוי-לקוחות.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'nechami-crm', v: 1, customers: [{ id: 'a', name: 'א' }], orders: [{ id: 'b' }] })) });
  await expect(page.getByText('הלקוחות כאן ✓ 1 לקוחות ו-1 הזמנות')).toBeVisible();
  expect([...saved.keys()].sort()).toEqual(['customers/a', 'orders/b']);
});

for (const [who, o] of [['מנהל אחר (לא נחמי)', { name: 'SAVYON' }], ['נחמי, כשהלקוחות כבר במסד', { has: true }]] as const)
  test(`${who}: לא שואלים ולא לוקחים כלום מהטלפון`, async ({ page }) => {
    const saved = await staff(page, { phone: true, ...o });
    await expect(page.getByRole('heading', { name: 'לראות וליהנות' })).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(page.getByLabel('השלמת הלקוחות')).toHaveCount(0);
    expect(saved.has('customers/c1')).toBe(false);
  });

test('מי שאין לו גישה ללקוחות לא רואה את הבקשה', async ({ page }) => {
  await staff(page, { phone: true, crm: false });
  await expect(page.getByRole('heading', { name: 'לראות וליהנות' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByLabel('השלמת הלקוחות')).toHaveCount(0);
});
