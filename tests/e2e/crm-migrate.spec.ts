// העברת הלקוחות מהטלפון (האפליקציה הישנה) למסד. הכול מדומה – שום לקוח לא נכתב באמת.
// הכלל: העותק הישן בטלפון לא נמחק אף פעם, ו"הועבר" מסומן רק כשהכול באמת הגיע.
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
const marked = (page: Page) => page.evaluate(() => localStorage.getItem('crm_sb_migrated')); // סומן "הועבר"?

test('הלקוחות עולים מהטלפון, והעותק הישן נשאר גם אחרי יציאה', async ({ page }) => {
  const saved = new Map<string, unknown>();
  await setup(page, { up: true }, saved);
  await page.goto('crm/');
  await expect.poll(() => marked(page)).not.toBeNull();           // הסתיים
  expect([...saved.keys()]).toContain('c1');                      // הגיע למסד
  await page.evaluate((k) => localStorage.removeItem(k), KEY);    // יצאו מהחשבון
  await page.goto('crm/?x=1');
  await expect(page.getByText('ניהול הלקוחות פתוח רק לצוות')).toBeVisible();
  expect(await old(page)).toBe(1);                                // לא נמחק
});

test('האינטרנט נופל באמצע: לא מסומן כהועבר, לא נמחק, ועולה כשהוא חוזר', async ({ page }) => {
  const net = { up: false }; const saved = new Map<string, unknown>();
  await setup(page, net, saved);
  await page.goto('crm/');
  await expect(page.getByText(/שינויים שמורים בטלפון/)).toBeVisible(); // ממתין
  expect(await marked(page)).toBeNull();                          // לא סומן
  expect(await old(page)).toBe(1);                                // קיים
  net.up = true;
  await page.goto('crm/?x=2');                                    // נכנסים שוב עם אינטרנט
  await expect.poll(() => saved.has('c1')).toBe(true);            // עלה
  expect(await old(page)).toBe(1);
});
