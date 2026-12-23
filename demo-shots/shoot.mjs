// צילום מסכים לדמו העיצוב (390×844, כמו טלפון). שום כתיבה לא יוצאת מהדפדפן.
// הרצה: node demo-shots/shoot.mjs <תיקיית-יעד> [base-url]
import { chromium } from '@playwright/test';                       // הדפדפן
import { mkdirSync, readFileSync } from 'node:fs';                  // יצירת תיקייה, קריאת ההגדרות
const SUPABASE_URL = readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8').match(/SUPABASE_URL = '([^']+)'/)[1]; // כתובת המסד (לחסימה)

const OUT = process.argv[2] || 'demo-shots/before';                 // לאן שומרים
const BASE = process.argv[3] || 'http://localhost:5173/nechami-app/'; // שרת הפיתוח
const ONLY = process.argv[4] ? new RegExp(process.argv[4]) : null;  // רק חלק מהצילומים
mkdirSync(OUT, { recursive: true });                                // התיקייה קיימת

const UID = '00000000-0000-4000-8000-000000000ad0';                 // מנהלת מדומה (רק בדפדפן)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`;
const SESSION = JSON.stringify({ access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
const KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' };

// [שם קובץ, כתובת, צוות?, הכנה לפני הצילום]
const SHOTS = [
  ['01-home', '/', false],
  ['02-home-scroll', '/', false, async (p) => { await p.mouse.wheel(0, 900); await p.waitForTimeout(500); }],
  ['03-prayer-popup', '/', false, async (p) => { await p.evaluate(() => localStorage.removeItem('nm2:prayer-pop')); await p.reload(); await p.waitForTimeout(2200); }],
  ['04-menu', '/', false, async (p) => { await p.getByRole('button', { name: 'תפריט' }).click(); await p.waitForTimeout(400); }],
  ['05-new', '/new', false],
  ['06-corner-first', 'corner:0', false],
  ['07-corner-recipes', 'corner:מתכונים', false],
  ['08-corner-coupons', 'corner:קופונים', false],
  ['09-corner-lost', 'corner:השבת אבידה', false],
  ['10-corner-shidduch', 'corner:שידוכים', false],
  ['11-corner-raffle', 'corner:הגרלות', false],
  ['12-item', 'item', false],
  ['13-publish', '/publish', false],
  ['14-form-prayer', '/publish/prayer_names', false],
  ['15-form-lost', 'form:1', false],
  ['16-raffle', '/raffle', false],
  ['17-install', '/install', false],
  ['18-login', '/login', false],
  ['19-admin-today', '/admin/today', true],
  ['20-admin-upload', '/admin/upload', true],
  ['21-admin-library', '/admin/library', true],
  ['22-admin-stats', '/admin/stats', true],
  ['23-admin-menu', '/admin/today', true, async (p) => { await p.getByRole('button', { name: 'תפריט' }).click(); await p.waitForTimeout(400); }],
];

const browser = await chromium.launch();                            // דפדפן אחד לכל הצילומים
async function newPage(staff) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', serviceWorkers: 'block', hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript(([k, v, s]) => {                         // בלי חלונות קופצים (אלא אם מבקשים), וצוות מדומה אם צריך
    try { if (!localStorage.getItem('nm2:prayer-pop')) localStorage.setItem('nm2:prayer-pop', 'sent'); localStorage.setItem('nm2:raffle-pop', 'x'); if (s) localStorage.setItem(k, v); } catch { /* */ }
  }, [KEY, SESSION, staff]);
  await page.route(`${SUPABASE_URL}/**`, async (route) => {         // כל בקשה למסד
    const r = route.request(), url = r.url(), m = r.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const readPost = url.includes('/storage/v1/object/sign/') || url.includes('/rpc/raffle_info');
    if (url.includes('/auth/v1/') || url.includes('/functions/v1/') || (m !== 'GET' && m !== 'HEAD' && !readPost)) // כתיבה / כניסה / פונקציות
      return route.fulfill({ status: 200, json: null, headers: CORS });  // עונים בדפדפן – לא יוצא כלום
    if (staff && url.includes('/rest/v1/staff')) return route.fulfill({ json: [{ role: 'admin', display_name: 'נחמי', can_crm: false }], headers: CORS });
    const h = { ...r.headers() }; if (staff) delete h.authorization; // קריאה רגילה כקהל
    return route.continue({ headers: h });
  });
  return page;
}

// מוצאים מזהים אמיתיים לפינות/פריט מתוך הבית
const probe = await newPage(false);
await probe.goto(BASE + '#/'); await probe.locator('nav[aria-label="פינות"] a[href*="/c/"]').first().waitFor();
const corners = await probe.$$eval('nav[aria-label="פינות"] a[href*="/c/"]', (as) => as.map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') })));
await probe.goto(BASE + '#/new'); await probe.waitForTimeout(2500);
const itemHref = await probe.locator('a[href*="/i/"]').first().getAttribute('href').catch(() => null);
await probe.goto(BASE + '#/publish'); await probe.waitForTimeout(1500);
const forms = await probe.$$eval('a[href*="/publish/"]', (as) => as.map((a) => a.getAttribute('href')));
await probe.context().close();

for (const [name, path, staff, prep] of SHOTS) {
  if (ONLY && !ONLY.test(name)) continue;
  let hash = path;
  if (path.startsWith('corner:')) { const k = path.slice(7); const c = /^\d+$/.test(k) ? corners[+k] : corners.find((c) => c.t.includes(k)); if (!c) { console.log('skip', name); continue; } hash = c.h.replace(/^#/, ''); }
  if (path === 'item') { if (!itemHref) continue; hash = itemHref.replace(/^#/, ''); }
  if (path.startsWith('form:')) { const f = forms.find((h) => /lost/.test(h)) ?? forms[+path.slice(5)]; if (!f) continue; hash = f.replace(/^#/, ''); }
  const page = await newPage(staff);
  await page.goto(BASE + '#' + hash);
  await page.waitForTimeout(2500);                                  // נתונים ותמונות
  if (prep) await prep(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('ok', name, hash);
  await page.context().close();
}
await browser.close();
