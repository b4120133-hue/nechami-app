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

test.describe('מסך "להוריד את האפליקציה" (#/install) – הקישור לסטטוס', () => {
  test('מתוך וואטסאפ באנדרואיד: כפתור "לפתוח בכרום" (משם אי אפשר להתקין)', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 WhatsApp/2.24' }));
    await openApp(page, '/install');
    const a = page.getByRole('link', { name: 'לפתוח בכרום' });
    await expect(a).toBeVisible();
    expect(await a.getAttribute('href')).toMatch(/^intent:\/\/.*package=com\.android\.chrome/); // פותח את אותו דף בכרום
  });
  test('מתוך וואטסאפ באייפון: הסבר לפתוח ב-Safari', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 WhatsApp/2.24' }));
    await openApp(page, '/install');
    await expect(page.getByText('פתיחה ב-Safari')).toBeVisible();
  });
  test('אייפון בספארי: ההסבר פתוח מיד, בלי ללחוץ', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1' }));
    await openApp(page, '/install');
    await expect(page.getByText('גוללים ובוחרים')).toBeVisible();
  });
  test('כבר מותקן: "כבר מותקנת" וכפתור לאפליקציה', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await openApp(page, '/install');
    await expect(page.getByText('האפליקציה כבר מותקנת אצלך')).toBeVisible();
  });
});
