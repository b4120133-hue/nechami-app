// בדיקות "חדש מאז הביקור הקודם" ו"🎬 סרטון היום" במסך הבית. הפינות והפריטים מדומים (כדי שהתאריכים יהיו קבועים). שום דבר לא נכתב.
import { test, expect } from './fixtures';                                       // כלים משותפים
import type { Page } from '@playwright/test';                                     // תיאור דף

const H = 3600e3;                                                                 // שעה
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();            // לפני X שעות
const CORNERS = [                                                                 // פינות מדומות
  { id: 'c1', parent_id: null, title: 'מתכונים', sort: 1, icon: '🍲' },
  { id: 'c2', parent_id: null, title: 'טיפים', sort: 2, icon: '💡' },
  { id: 'c1a', parent_id: 'c1', title: 'עוגות', sort: 3, icon: '🍰' },           // פינת-משנה של מתכונים
];
const item = (id: string, h: number, corner: string, kind = 'image') => ({        // פריט מדומה
  id, title: `פריט ${id}`, kind, corner_id: corner, status: 'published', published_at: ago(h), thumb_path: `${id}.webp`, body: null, drive_file_id: null,
});
const FRESH = [item('a', 2, 'c1a'), item('b', 20, 'c2'), item('c', 30, 'c2')]; // לפני שעתיים, לפני 20 שעות, לפני 30 שעות (כבר לא ב"חדש")
const VIDEOS = [item('v3', 5, 'c2', 'video'), item('v1', 50, 'c2', 'video'), item('v2', 90, 'c2', 'video')]; // סרטונים

async function openHome(page: Page, lastVisitHoursAgo?: number, videos = VIDEOS) {                // פותח את הבית עם נתונים מדומים
  if (lastVisitHoursAgo !== undefined) await page.addInitScript((t) => {        // "הייתה כאן לפני X שעות" (רק בפתיחה הראשונה של הלשונית)
    if (sessionStorage.getItem('lastVisit') === null) localStorage.setItem('lastVisit', String(t));
  }, Date.now() - lastVisitHoursAgo * H);
  await page.route('**/rest/v1/corners*', (r) => r.fulfill({ json: CORNERS }));  // הפינות
  await page.route('**/rest/v1/items*', (r) =>                                     // הפריטים: סרטונים או "חדש"
    r.fulfill({ json: r.request().url().includes('kind=eq.video') ? videos : FRESH }));
  await page.route('**/storage/v1/object/public/thumbs/**', (r) => r.fulfill({ status: 404 })); // תמונות – לא חשוב כאן
  await page.goto('./#/');
  await expect(page.locator('nav[aria-label="פינות"] a').first()).toBeVisible();     // הבית נטען
}
async function openNew(page: Page) {                                                // מהבית ל"חדש"
  await page.locator('nav[aria-label="פינות"] a').first().click();
  await expect(page.locator('.nb-grid a.nb')).toHaveCount(2);                 // רק מה שעלה ב-24 השעות האחרונות
}

const badges = (page: Page) => page.locator('.nb-grid a.nb').evaluateAll((els) => els.map((e) => !!e.querySelector('.nb-new'))); // לכל כרטיס: יש "חדש"?

test.describe('חדש מאז הביקור הקודם', () => {
  test('פעם ראשונה: כל מה שעלה השבוע מסומן, בלי ספירה', async ({ page }) => {
    await openHome(page);
    await expect(page.locator('.corner .count')).toHaveCount(0);                     // פעם ראשונה – בלי מספר
    await openNew(page);
    expect(await badges(page)).toEqual([true, true]);                              // שניהם מהיממה האחרונה
    await expect(page.getByRole('link', { name: /פריט c/ })).toHaveCount(0);       // לפני 30 שעות – לא ב"חדש"
    await expect(page.locator('.since')).toHaveCount(0);                            // אין "מאז הביקור הקודם"
  });

  test('ביקור חוזר: רק מה שעלה מאז מסומן, עם ספירה ונקודה על הפינה', async ({ page }) => {
    await openHome(page, 10);                                                       // הייתה כאן לפני 10 שעות
    await expect(page.locator('.corner .count')).toHaveText('1');                    // על "חדש": כמה נוספו
    const nav = page.locator('nav[aria-label="פינות"]');
    await expect(nav.getByRole('link', { name: /מתכונים/ }).getByRole('img', { name: 'יש חדש' })).toBeVisible(); // הפריט בפינת-משנה → נקודה על "מתכונים"
    await expect(nav.getByRole('link', { name: /טיפים/ }).locator('.dot')).toHaveCount(0); // בטיפים אין חדש
    await page.reload();                                                            // רענון באמצע הביקור – אותו "קודם"
    await openNew(page);
    expect(await badges(page)).toEqual([true, false]);                             // רק מה שעלה לפני שעתיים
    await expect(page.locator('.since')).toHaveText('אחד חדש מאז הביקור הקודם');
  });

  test('ביקור חוזר אחרי שהכול כבר נראה: אין סימון ואין ספירה', async ({ page }) => {
    await openHome(page, 1);                                                        // הייתה כאן לפני שעה
    await expect(page.locator('.corner .dot, .corner .count')).toHaveCount(0);
    await openNew(page);
    expect(await badges(page)).toEqual([false, false]);
    await expect(page.locator('.since')).toHaveCount(0);
  });
});

test.describe('סרטון היום', () => {
  test('מוצג סרטון אחד, לפי התאריך בישראל', async ({ page }) => {
    await openHome(page);
    const d = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // היום בישראל
    const ids = VIDEOS.map((v) => v.id).sort();                                     // אותו סדר קבוע כמו בקוד
    const want = ids[Math.floor(Date.parse(d) / 864e5) % ids.length];               // הסרטון שצריך להופיע היום
    const hero = page.locator('a.hero');
    await expect(hero).toHaveCount(1);
    await expect(hero).toHaveAttribute('href', `#/i/${want}`);                     // הסרטון הנכון
    await expect(hero).toHaveAccessibleName(`סרטון היום: פריט ${want}`);            // קורא מסך שומע מה זה
  });

  test('אין סרטונים – אין אזור ריק', async ({ page }) => {
    await openHome(page, undefined, []);                                            // אין סרטונים
    await expect(page.getByRole('heading', { name: /סרטון היום/ })).toHaveCount(0);
  });
});

test('הבית: פינות שקשורות זו לזו יושבות יחד, ופינה לא מוכרת נכנסת ל"עוד"', async ({ page }) => {
  const c = (id: string, title: string, sort: number) => ({ id, parent_id: null, title, sort, icon: '⭐' });
  await page.route('**/rest/v1/corners*', (r) => r.fulfill({ json: [c('1', 'מסירות יד 2', 1), c('2', 'נחמית', 2), c('3', 'פינה אחרת', 3), c('4', 'מכירות יד 2', 4), c('5', 'קופונים', 5), c('6', 'מתכונים', 6)] }));
  await page.route('**/rest/v1/items*', (r) => r.fulfill({ json: [] }));
  await page.goto('./#/');
  await expect(page.locator('nav[aria-label="פינות"]').locator('h2, a')).toHaveText([/לראות/, /חדש/, /נחמית/, /מתכונים/, /קונים/, /קופונים/, /מכירות/, /מסירות/, /עוד/, /פינה אחרת/]);
});
