// בדיקות ניווט: התפריט (☰ למעלה מימין) נפתח ונסגר (Esc, לחיצה על הרקע, ✕), מציג את הפינות,
// מעבר לפינה ולפריט, כפתור החזרה, וקישורים ישנים (#/legacy/N ו-#t-1.1.N) שמגיעים לפינה הנכונה.
import { test, expect, getCornersAnon, getPublishedAnon, hrefIds, openApp, waitHomeReady, type CornerRow } from './fixtures'; // כלים משותפים
import type { Page } from '@playwright/test';                                 // תיאור דף

const menu = (page: Page) => page.locator('nav.menu');                       // מגירת התפריט
async function openMenu(page: Page) {                                         // פתיחת התפריט
  await page.getByRole('button', { name: 'תפריט', exact: true }).click();                  // לחיצה על ☰
  await expect(menu(page)).toHaveClass(/\bon\b/);                             // המגירה פתוחה
  await expect(menu(page)).toHaveAttribute('aria-hidden', 'false');           // וגלויה לקוראי מסך
}
async function expectClosed(page: Page) {                                     // התפריט סגור?
  await expect(menu(page)).not.toHaveClass(/\bon\b/);                         // בלי class פתוח
  await expect(menu(page)).toHaveAttribute('aria-hidden', 'true');            // מוסתר מקוראי מסך
}

test.describe('תפריט', () => {
  test('נפתח מימין למעלה ונסגר ב-Esc, ברקע וב-✕', async ({ page, request }) => {
    const top = (await getCornersAnon(request)).filter((c) => !c.parent_id);   // הפינות הראשיות מהמסד
    await openApp(page);                                                       // הבית
    await waitHomeReady(page);                                                 // טעון
    const btn = page.getByRole('button', { name: 'תפריט', exact: true });                   // כפתור ☰
    const box = (await btn.boundingBox())!;                                    // מיקום הכפתור
    const vw = page.viewportSize()!.width;                                     // רוחב המסך
    expect(box.x, 'הכפתור בצד ימין').toBeGreaterThan(vw / 2);                   // RTL: ימין
    expect(box.y, 'הכפתור למעלה').toBeLessThan(80);                            // בפס העליון
    await expectClosed(page);                                                  // בהתחלה סגור

    await openMenu(page);                                                      // פותחים
    await expect(btn).toHaveAttribute('aria-expanded', 'true');                // הכפתור מדווח "פתוח"
    const m = menu(page);                                                      // המגירה
    const mBox = (await m.boundingBox())!;                                     // מיקום המגירה
    expect(mBox.x + mBox.width, 'המגירה צמודה לימין').toBeGreaterThan(vw - 2); // נפתחת מצד ימין
    for (const c of top) await expect(m.getByRole('link', { name: c.title, exact: false })).toBeVisible(); // כל הפינות בתפריט
    await expect(m.getByRole('link', { name: /דף הבית/ })).toBeVisible();      // קישור לבית
    await expect(m.getByRole('link', { name: /פרסום בקהילה/ })).toBeVisible(); // קישור לטפסים
    await expect(m.getByRole('link', { name: 'כניסת צוות' })).toBeVisible();   // כניסת צוות (קהל)
    await expect(m.getByText('הניהול שלי')).toHaveCount(0);                     // אין תפריט ניהול לקהל
    await expect(m.getByText('לראות כמו הקהל')).toHaveCount(0);                 // אין מתג צוות לקהל

    await page.keyboard.press('Escape');                                       // Esc
    await expectClosed(page);                                                  // נסגר

    await openMenu(page);                                                      // שוב פותחים
    await page.locator('.m-shade').click({ position: { x: 8, y: 400 } });      // לחיצה על הרקע הכהה (בצד שמאל)
    await expectClosed(page);                                                  // נסגר

    await openMenu(page);                                                      // שוב פותחים
    await page.getByRole('button', { name: 'סגירת התפריט' }).click();          // ✕
    await expectClosed(page);                                                  // נסגר
  });

  test('מעבר לפינה ולפריט, וחזרה אחורה', async ({ page, request, guard }) => {
    const corners = await getCornersAnon(request);                             // כל הפינות
    const published = await getPublishedAnon(request);                         // כל הפריטים לקהל
    const withItems = corners.find((c) => !c.parent_id && published.some((p) => p.corner_id === c.id)) as CornerRow; // פינה ראשית שיש בה פריטים משלה
    expect(withItems, 'יש פינה ראשית עם פריטים').toBeTruthy();                 // אחרת אין מה לבדוק
    const inCorner = published.filter((p) => p.corner_id === withItems.id);    // רק הפריטים שלה עצמה – מה שבתיקיות לא מוכפל בה

    await openApp(page);                                                       // הבית
    await waitHomeReady(page);                                                 // טעון
    await openMenu(page);                                                      // תפריט
    await menu(page).getByRole('link', { name: withItems.title }).click();     // לפינה
    await expect(page).toHaveURL(new RegExp(`#/c/${withItems.id}$`));          // הכתובת של הפינה
    await expectClosed(page);                                                  // התפריט נסגר במעבר
    await expect(page.getByRole('heading', { level: 1 })).toContainText(withItems.title); // שם הפינה בכותרת

    const subs = corners.filter((c) => c.parent_id === withItems.id);          // פינות-משנה
    if (subs.length) {                                                         // אם יש
      const nav = page.getByRole('navigation', { name: 'פינות-משנה' });        // הרשימה שלהן
      for (const s of subs) await expect(nav.getByRole('link', { name: s.title, exact: true })).toBeVisible(); // כל אחת מוצגת
    }
    const cards = page.locator('.grid a.card');                                // כרטיסי הפריטים
    await expect(cards).toHaveCount(Math.min(24, inCorner.length));            // אותה כמות כמו במסד (עמוד ראשון)
    const ids = hrefIds(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href'))), '#/i/'); // המזהים
    const allowed = new Set(inCorner.map((p) => p.id));                       // הפריטים של הפינה במסד
    for (const id of ids) expect(allowed.has(id), `פריט ${id} לא שייך לפינה`).toBe(true); // אין פריט זר
    if (inCorner.length <= 24) expect(new Set(ids)).toEqual(allowed);          // עמוד אחד – בדיוק אותם פריטים

    const first = inCorner.find((p) => p.id === ids[0])!;                      // הפריט הראשון בגלריה
    await cards.first().click();                                               // לפריט
    await expect(page).toHaveURL(new RegExp(`#/i/${first.id}$`));              // הכתובת של הפריט
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(first.title); // כותרת הפריט

    await page.getByRole('button', { name: 'חזרה' }).click();                  // חזרה
    await expect(page).toHaveURL(new RegExp(`#/c/${withItems.id}$`));          // חזרנו לפינה
    await page.getByRole('button', { name: 'חזרה' }).click();                  // עוד חזרה
    await expect(page).toHaveURL(/#\/$/);                                      // חזרנו לבית
    await waitHomeReady(page);                                                 // הבית מוצג
    expect(guard.blocked).toEqual([]);                                         // שום כתיבה
  });

  test('פינת-משנה נפתחת מתוך פינה', async ({ page, request }) => {
    const corners = await getCornersAnon(request);                             // כל הפינות
    const sub = corners.find((c) => c.parent_id);                              // פינת-משנה כלשהי
    test.skip(!sub, 'אין פינות-משנה במסד');                                    // אם אין – מדלגים
    await openApp(page, `/c/${sub!.parent_id}`);                               // פינת האם
    await page.getByRole('navigation', { name: 'פינות-משנה' }).getByRole('link', { name: sub!.title }).click(); // לפינת-המשנה
    await expect(page).toHaveURL(new RegExp(`#/c/${sub!.id}$`));               // הכתובת שלה
    await expect(page.getByRole('heading', { level: 1 })).toContainText(sub!.title); // השם שלה
  });

  test('כתובת לא מוכרת חוזרת לבית', async ({ page }) => {
    await openApp(page, '/no-such-screen');                                    // כתובת שלא קיימת
    await expect(page).toHaveURL(/#\/$/);                                      // הועברנו לבית
    await waitHomeReady(page);                                                 // הבית מוצג
  });
});

test.describe('קישורים ישנים', () => {
  test('#/legacy/N מעביר לפינה הראשית עם אותו מספר', async ({ page, request }) => {
    const top = (await getCornersAnon(request)).filter((c) => !c.parent_id);   // פינות ראשיות
    for (const n of [1, 3, top[top.length - 1].sort]) {                        // ראשונה, אמצעית ואחרונה
      const target = top.find((c) => c.sort === n)!;                           // הפינה הצפויה
      await openApp(page, `/legacy/${n}`);                                     // הקישור הישן
      await expect(page).toHaveURL(new RegExp(`#/c/${target.id}$`));           // הגענו לפינה הנכונה (לא לפינת-משנה עם אותו מספר)
      await expect(page.getByRole('heading', { level: 1 })).toContainText(target.title); // השם שלה
    }
  });

  test('#t-1.1.N (האפליקציה הישנה) מעביר לפינה', async ({ page, request }) => {
    const top = (await getCornersAnon(request)).filter((c) => !c.parent_id);   // פינות ראשיות
    const target = top.find((c) => c.sort === 2)!;                             // פינה מספר 2
    await page.goto('./#t-1.1.2');                                             // הקישור כפי ששותף פעם
    await expect(page).toHaveURL(new RegExp(`#/c/${target.id}$`));             // הגענו לפינה
    await expect(page.getByRole('heading', { level: 1 })).toContainText(target.title); // השם שלה
  });

  test('מספר שלא קיים חוזר לבית', async ({ page }) => {
    for (const n of ['999', 'abc']) {                                          // מספר גדול / לא מספר
      await openApp(page, `/legacy/${n}`);                                     // הקישור
      await expect(page).toHaveURL(/#\/$/);                                    // לבית
    }
    await waitHomeReady(page);                                                 // הבית מוצג
  });
});

test.describe('חזרה וסרגל תחתון', () => {
  test('"חזרה" מחזיר מסך אחד אחורה – גם אחרי שהאפליקציה נטענה מחדש (עדכון)', async ({ page }) => {
    await openApp(page);                                                       // הבית
    await waitHomeReady(page);
    await page.locator('nav[aria-label="פינות"] a').nth(1).click();           // פינה
    await expect(page).toHaveURL(/#\/c\//);
    const corner = page.url();                                                 // כתובת הפינה
    await page.goto(page.url().replace(/#.*/, '#/new'));                       // מסך נוסף (כמו לחיצה)
    await page.evaluate(() => history.back());                                 // חזרה לפינה בדרך הדפדפן
    await expect(page).toHaveURL(corner);
    await page.getByRole('link', { name: 'חדש', exact: true }).last().click(); // מהסרגל התחתון ל"חדש"
    await expect(page).toHaveURL(/#\/new$/);
    await page.reload();                                                       // כמו עדכון אוטומטי של האפליקציה
    await page.getByRole('button', { name: 'חזרה' }).click();                 // חזרה אחת
    await expect(page).toHaveURL(corner);                                      // לפינה – לא לבית
  });

  test('סרגל תחתון לקהל: דף הבית, חדש, השמורים שלי – המסך הנוכחי מודגש', async ({ page }) => {
    await openApp(page);
    const bar = page.getByRole('navigation', { name: 'קיצורים' });
    await expect(bar.getByRole('link')).toHaveText(['דף הבית', 'חדש', 'השמורים שלי']);
    await expect(bar.getByRole('link', { name: 'דף הבית' })).toHaveClass(/\bon\b/);
    await bar.getByRole('link', { name: 'השמורים שלי' }).click();
    await expect(page).toHaveURL(/#\/liked$/);
    await expect(bar.getByRole('link', { name: 'השמורים שלי' })).toHaveClass(/\bon\b/);
  });
});
