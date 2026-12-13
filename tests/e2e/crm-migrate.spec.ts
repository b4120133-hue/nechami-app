// העברת הלקוחות מהטלפון (האפליקציה הישנה) למסד. הכול מדומה – שום לקוח לא נכתב באמת.
// הכלל: מסך הלקוחות לא מעלה כלום לבד (ההעברה – רק מדף הבית, אצל נחמי), והעותק הישן בטלפון לא נמחק אף פעם.
import type { Page } from '@playwright/test';
import { test, expect, REST } from './fixtures';

const UID = '00000000-0000-4000-8000-000000000abc';               // משתמש שלא קיים במסד
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף
const KEY = `sb-${new URL(REST).hostname.split('.')[0]}-auth-token`;
const SESSION = JSON.stringify({ access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });

async function setup(page: Page, net: { up: boolean }, saved: Map<string, unknown>) {
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: { role: 'admin', can_crm: true, display_name: 'בדיקה' } }));
  await page.route('**/rest/v1/crm_docs**', (r) => {               // המסד המדומה
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ json: [...saved].map(([id, doc]) => ({ col: 'customers', id, doc, updated_at: '2026-12-13T00:00:00Z' })) });
    if (q.method() !== 'POST' || !net.up) return r.abort('internetdisconnected'); // "נפל האינטרנט"
    const b = q.postDataJSON(); saved.set(b.id, b.doc);
    return r.fulfill({ status: 201, json: [{ updated_at: '2026-12-13T00:00:00Z' }] });
  });
  await page.goto('manifest.webmanifest');                        // אותה כתובת, בלי להפעיל את האפליקציה
  await page.evaluate(([k, v]) => new Promise<void>((ok, bad) => { // טלפון עם לקוחה אחת מהאפליקציה הישנה
    localStorage.setItem(k, v);
    const r = indexedDB.open('nechami-crm', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => bad(r.error);
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put([{ id: 'c1', name: 'לקוחה' }], 'crm_customers'); t.oncomplete = () => { r.result.close(); ok(); }; };
  }), [KEY, SESSION]);
}
const old = (page: Page) => page.evaluate(() => new Promise<number>((ok) => { // כמה לקוחות נשארו בעותק הישן
  const r = indexedDB.open('nechami-crm', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('crm_customers'); g.onsuccess = () => { r.result.close(); ok((g.result ?? []).length); }; };
}));

test('פתיחת מסך הלקוחות לא מעלה כלום מהטלפון, והעותק הישן לא נמחק', async ({ page }) => {
  const saved = new Map<string, unknown>(), writes: string[] = [];
  await setup(page, { up: true }, saved);
  page.on('request', (r) => { if (r.url().includes('/rest/v1/crm_docs') && r.method() !== 'GET') writes.push(r.method()); });
  const loaded = page.waitForResponse('**/rest/v1/crm_docs**');   // המסך קרא מהמסד
  await page.goto('crm/');
  await loaded; await page.waitForTimeout(2500);
  expect(writes).toEqual([]);                                     // לא נכתב כלום
  expect(saved.size).toBe(0);
  await page.evaluate((k) => localStorage.removeItem(k), KEY);    // יצאו מהחשבון
  await page.goto('crm/?x=1');
  await expect(page.getByText('ניהול הלקוחות פתוח רק לצוות')).toBeVisible();
  expect(await old(page)).toBe(1);                                // לא נמחק
});
