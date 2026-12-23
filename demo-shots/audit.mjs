// משווה כל מסך: אילו כפתורים, קישורים ושדות היו לפני ואילו יש אחרי. בודק גם חריגה לצדדים, ניגודיות וגודל כפתורים.
// הרצה: node demo-shots/audit.mjs <תיקיית-צילומים>   (הגרסה הישנה ב-5401, החדשה ב-5402)
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const URLDB = readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8').match(/SUPABASE_URL = '([^']+)'/)[1];
const guard = readFileSync(new URL('../demo/guard.js', import.meta.url), 'utf8').replace('__SUPABASE_URL__', URLDB); // אותו שומר בשתי הגרסאות
const OUT = process.argv[2] || 'demo-shots/final'; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(), leaks = [], report = {};

async function page(role) {                                        // דפדפן נקי לכל תפקיד
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('demo:staff', s); if (!localStorage.getItem('nm2:prayer-pop')) localStorage.setItem('nm2:prayer-pop', 'sent'); localStorage.setItem('nm2:raffle-pop', 'x'); } catch { /**/ } }, role ? '1' : '0');
  await ctx.addInitScript(guard.replace("role: 'admin', display_name: 'נחמי', can_crm: true }]", `role: '${role || 'admin'}', display_name: 'נחמי', can_crm: ${role !== 'editor'} }]`).replace("b.id = 'demo-bar'", "return; b.id = 'x'"));
  const p = await ctx.newPage();
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith('http://localhost') && !['GET', 'HEAD', 'OPTIONS'].includes(r.method()) && !/object\/sign|raffle_info/.test(u)) leaks.push(`${r.method()} ${u}`); });
  return p;
}
const names = (p) => p.evaluate(() => {                            // כל מה שאפשר ללחוץ או למלא
  const out = [];
  for (const e of document.querySelectorAll('a[href],button,summary,input,select,textarea,option,[role=button]')) {
    if (e.closest('#demo-bar')) continue;
    const lab = e.labels?.[0] ? [...e.labels[0].childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ') : '';
    const n = (e.getAttribute('aria-label') || lab || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? e.placeholder || e.name || '' : e.textContent) || '').replace(/[^\p{L}\p{N}%₪ ]/gu, ' ').replace(/\s+/g, ' ').trim();
    out.push(`${e.tagName.toLowerCase()}|${n}|${e.tagName === 'A' ? e.getAttribute('href').replace(location.origin, '') : ''}`);
  }
  return out;
});
const checks = (p) => p.evaluate(() => {                           // בדיקות מראה
  const bad = [], W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) bad.push(`חריגה לצדדים ${document.documentElement.scrollWidth}`);
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && +s.opacity > .1; };
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.closest('svg')) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own) {
      let q = e, bg = null; while (q && !bg) { const c = rgb(getComputedStyle(q).backgroundColor); if (c.length === 3 || c[3] > .9) bg = c; q = q.parentElement; }
      const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg || [61, 28, 105]), c = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (c < 4.5 && !e.closest(':disabled,.off,option')) bad.push(`ניגודיות ${c.toFixed(1)}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 30)}"`);
    }
    if (/^(A|BUTTON|SUMMARY|SELECT)$/.test(e.tagName)) { const r = e.getBoundingClientRect(); if (r.height < 43.5) bad.push(`נמוך ${Math.round(r.height)}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 30)}"`); }
  }
  return [...new Set(bad)];
});

const pr = await page(''); await pr.goto('http://localhost:5402/nechami-app/#/'); await pr.locator('nav[aria-label="פינות"] a[href*="/c/"]').first().waitFor();
const corners = await pr.$$eval('nav[aria-label="פינות"] a[href*="/c/"]', (as) => as.map((a) => a.getAttribute('href').slice(1)));
await pr.goto('http://localhost:5402/nechami-app/#/new'); await pr.waitForTimeout(2500);
const items = (await pr.$$eval('a[href*="/i/"]', (as) => as.map((a) => a.getAttribute('href').slice(1)))).slice(0, 2);
await pr.goto('http://localhost:5402/nechami-app/#/publish'); await pr.waitForTimeout(1500);
const forms = await pr.$$eval('a[href*="/publish/"]', (as) => as.map((a) => a.getAttribute('href').slice(1)));
const pub = ['/', '/new', ...corners, ...items, '/liked', '/publish', ...forms, '/publish/prayer_names', '/raffle', '/install', '/login'];
const adm = ['today', 'review', 'upload', 'library', 'requests', 'stats', 'weekly', 'wa-link', 'shabbat', 'weather', 'raffle', 'backup', 'recipe-new', 'compliment-new', 'sort', 'sort-upload', 'team', 'help'].map((x) => `/admin/${x}`);
const plan = [['', pub], ['admin', ['/', ...corners, ...items, ...adm]], ['editor', ['/', corners[1], items[0], ...adm]]];

for (const [role, routes] of plan) for (const [ver, port] of [['old', 5401], ['new', 5402]]) {
  const p = await page(role);
  for (const [i, r] of [...new Set(routes)].entries()) {
    const k = `${role || 'קהל'} ${r}`; report[k] ??= {};
    await p.goto('about:blank'); await p.goto(`http://localhost:${port}/nechami-app/#${r}`); await p.waitForTimeout(r.startsWith('/admin') ? 2200 : 1700);
    const base = ver === 'new' ? await checks(p) : [];
    if (ver === 'new' && role !== 'editor') await p.screenshot({ path: `${OUT}/${role || 'public'}-${String(i).padStart(2, '0')}-${r.replace(/[^\w-]/g, '').slice(0, 24) || 'home'}.png`, fullPage: true });
    await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
    const m = p.getByRole('button', { name: 'תפריט', exact: true }); if (await m.count()) await m.first().click().catch(() => {});
    await p.waitForTimeout(350);
    report[k][ver] = { names: await names(p), bad: base, menu: ver === 'new' && i === 0 ? await checks(p) : [] };
  }
  await p.context().close();
}
await browser.close();
let miss = 0;
for (const [k, v] of Object.entries(report)) {
  const cnt = (a) => a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map()), o = cnt(v.old.names), n = cnt(v.new.names);
  const gone = [...o].filter(([x, c]) => (n.get(x) || 0) < c).map(([x]) => x), add = [...n].filter(([x, c]) => (o.get(x) || 0) < c).map(([x]) => x);
  v.sum = { old: v.old.names.length, new: v.new.names.length }; miss += gone.length;
  if (gone.length || add.length || v.new.bad.length || v.new.menu.length) console.log(`\n## ${k} (${v.sum.old} → ${v.sum.new})\n${gone.map((x) => ' - ' + x).join('\n')}\n${add.map((x) => ' + ' + x).join('\n')}\n${[...v.new.bad, ...v.new.menu].map((x) => ' ! ' + x).join('\n')}`);
}
console.log(`\nמסכים: ${Object.keys(report).length}, הבדלים: ${miss}, שליחות החוצה: ${leaks.length}`, leaks.slice(0, 10));
writeFileSync(`${OUT}/audit.json`, JSON.stringify(report));
