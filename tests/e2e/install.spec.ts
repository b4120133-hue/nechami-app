// כפתור "להוריד את האפליקציה לטלפון": התקנה בלחיצה, הסבר לאייפון, ונעלם אחרי התקנה. אירועי הדפדפן מדומים.
import { test, expect, openApp } from './fixtures';               // כלים משותפים
const NAME = '📲 להוריד את האפליקציה לטלפון';                     // שם הכפתור

test('כשהדפדפן תומך: לחיצה פותחת את חלון ההתקנה, ואחרי התקנה הכפתור נעלם', async ({ page }) => {
  await openApp(page, '/');
  await page.evaluate(() => {                                     // הדפדפן "מציע" התקנה
    const e = Object.assign(new Event('beforeinstallprompt'), { prompt: async () => { (window as unknown as { asked: number }).asked = 1; }, userChoice: new Promise(() => {}) });
    dispatchEvent(e);
  });
  await page.getByRole('button', { name: NAME }).click();
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(1); // החלון נפתח
  await page.evaluate(() => dispatchEvent(new Event('appinstalled'))); // הותקן
  await expect(page.getByRole('button', { name: NAME })).toHaveCount(0); // נעלם
});

test('אייפון: לחיצה מציגה הסבר קצר', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1' }));
  await openApp(page, '/');
  await page.getByRole('button', { name: NAME }).click();
  await expect(page.getByText('גוללים ובוחרים')).toBeVisible();   // ההסבר
});
