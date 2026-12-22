// בדיקת נגישות בסיסית בכל מסכי הקהל: לכל כפתור, קישור ושדה יש שם נגיש (מה שקורא המסך אומר),
// לכל תמונה יש alt, יש כותרת ראשית, והדף מוגדר עברית מימין לשמאל (lang=he, dir=rtl).
import { test, expect, getPublishedAnon, getCornersAnon, openApp } from './fixtures'; // כלים משותפים
import { FORMS } from '../../src/lib/forms';                                   // רשימת הטפסים
import type { Page } from '@playwright/test';                                  // תיאור דף

async function checkPage(page: Page, where: string) {                          // בדיקה של המסך הנוכחי
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');            // עברית
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');            // מימין לשמאל
  await expect(page.getByRole('heading', { level: 1 }), `${where}: כותרת ראשית`).toHaveCount(1); // כותרת אחת
  for (const role of ['button', 'link', 'textbox', 'searchbox', 'spinbutton'] as const) { // כל רכיב שאפשר להפעיל
    for (const el of await page.getByRole(role).all()) {                       // (רק מה שגלוי לקוראי מסך)
      await expect(el, `${where}: ${role} בלי שם נגיש`).toHaveAccessibleName(/\S/); // חייב שם
    }
  }
  const noAlt = await page.locator('img:not([alt])').count();                  // תמונות בלי alt בכלל
  expect(noAlt, `${where}: תמונה בלי alt`).toBe(0);                            // אסור
}

test.describe('נגישות בסיסית', () => {
  test('בית, תפריט פתוח, פינה ופריט', async ({ page, request }) => {
    const item = (await getPublishedAnon(request))[0];                         // פריט כלשהו
    const corner = (await getCornersAnon(request)).find((c) => c.id === item.corner_id)!; // הפינה שלו
    await page.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '' })); // נגן מדומה
    await openApp(page);                                                       // בית
    await expect(page.locator('nav[aria-label="פינות"] a').first()).toBeVisible(); // טעון
    await checkPage(page, 'בית');                                              // בודקים
    await page.getByRole('button', { name: 'תפריט', exact: true }).click();                 // פותחים תפריט
    await expect(page.locator('nav.menu')).toHaveClass(/\bon\b/);              // פתוח
    await checkPage(page, 'תפריט');                                            // בודקים גם את התפריט
    await openApp(page, `/c/${corner.id}`);                                    // פינה
    await expect(page.locator('.grid a.card').first()).toBeVisible();          // טעונה
    await checkPage(page, 'פינה');                                             // בודקים
    await openApp(page, `/i/${item.id}`);                                      // פריט
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.title); // טעון
    await checkPage(page, 'פריט');                                             // בודקים
  });

  test('פרסום בקהילה, כל הטפסים וכניסת צוות', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); // כאילו מהאפליקציה (יש טפסים שרק בה)
    await openApp(page, '/publish');                                           // רשימת הטפסים
    await checkPage(page, 'פרסום');                                            // בודקים
    for (const kind of Object.keys(FORMS)) {                                   // כל טופס
      await openApp(page, `/publish/${kind}`);                                 // פותחים
      await expect(page.getByRole('button', { name: 'שליחה' })).toBeVisible(); // טעון
      await checkPage(page, `טופס ${kind}`);                                   // בודקים
    }
    await openApp(page, '/login');                                             // כניסה
    await page.getByRole('button', { name: 'כניסה בדרך אחרת' }).click();       // פותחים את הדרכים האחרות
    await page.getByRole('button', { name: /להדביק כאן את הקישור/ }).click();  // גם תיבת ההדבקה
    await checkPage(page, 'כניסה');                                            // בודקים
  });
});
