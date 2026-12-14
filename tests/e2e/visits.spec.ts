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
const FRESH = [item('a', 2, 'c1a'), item('b', 30, 'c2'), item('c', 24 * 10, 'c2')]; // לפני שעתיים, לפני יום, לפני 10 ימים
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
  await expect(page.locator('.strip a.card')).toHaveCount(3);                       // "חדש" נטען
}

const badges = (page: Page) => page.locator('.strip a.card').evaluateAll((els) => els.map((e) => !!e.querySelector('.badge'))); // לכל כרטיס: יש "חדש"?

test.describe('חדש מאז הביקור הקודם', () => {
  test('פעם ראשונה: כל מה שעלה השבוע מסומן, בלי ספירה', async ({ page }) => {
    await openHome(page);
    expect(await badges(page)).toEqual([true, true, false]);                       // 10 ימים – כבר לא חדש
    await expect(page.locator('.since')).toHaveCount(0);                            // אין "מאז הביקור הקודם"
  });

  test('ביקור חוזר: רק מה שעלה מאז מסומן, עם ספירה ונקודה על הפינה', async ({ page }) => {
    await openHome(page, 10);                                                       // הייתה כאן לפני 10 שעות
    expect(await badges(page)).toEqual([true, false, false]);                      // רק מה שעלה לפני שעתיים
    await expect(page.locator('.since')).toHaveText('אחד חדש מאז הביקור הקודם');
    const nav = page.locator('nav[aria-label="פינות"]');
    await expect(nav.getByRole('link', { name: /מתכונים/ }).getByRole('img', { name: 'יש חדש' })).toBeVisible(); // הפריט בפינת-משנה → נקודה על "מתכונים"
    await expect(nav.getByRole('link', { name: /טיפים/ }).locator('.dot')).toHaveCount(0); // בטיפים אין חדש
    await page.reload();                                                            // רענון באמצע הביקור – אותו "קודם"
    await expect(page.locator('.since')).toHaveText('אחד חדש מאז הביקור הקודם');
  });

  test('ביקור חוזר אחרי שהכול כבר נראה: אין סימון ואין ספירה', async ({ page }) => {
    await openHome(page, 1);                                                        // הייתה כאן לפני שעה
    expect(await badges(page)).toEqual([false, false, false]);
    await expect(page.locator('.since')).toHaveCount(0);
    await expect(page.locator('.corner .dot')).toHaveCount(0);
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

test('הבית מופרד: נחמית לחוד, מתכונים לחוד (כולל פינת-משנה), וכל השאר יחד', async ({ page }) => {
  await page.route('**/rest/v1/corners*', (r) => r.fulfill({ json: [...CORNERS, { id: 'c9', parent_id: null, title: 'נחמית', sort: 11, icon: '🎀' }] }));
  await page.route('**/rest/v1/items*', (r) => r.fulfill({ json: [...FRESH, item('n', 1, 'c9')] }));
  await page.route('**/storage/v1/object/public/thumbs/**', (r) => r.fulfill({ status: 404 }));
  await page.goto('./#/');
  const strip = (name: string) => page.locator('section', { has: page.getByRole('heading', { name }) }).locator('.strip a.card');
  await expect(strip('נחמית')).toHaveCount(1);
  await expect(strip('מתכונים')).toHaveCount(1);
  await expect(strip('חדש בקהילה')).toHaveCount(2);
  await expect(page.locator('section:has(.strip)').first()).toContainText('נחמית');   // נחמית ראשונה
});
