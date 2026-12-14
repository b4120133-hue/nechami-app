// בדיקות מסך הבית והחיפוש: הבית נטען עם הפריטים שפורסמו, בלי שגיאות, בלי בקשות שנכשלו,
// ובלי "ספירת כניסה" כשרצים מ-localhost. החיפוש מחזיר את מה שהמסד מחזיר לקהל, ומצב "לא נמצא".
import { test, expect, anon, getCornersAnon, getPublishedAnon, hrefIds, openApp, waitHomeReady } from './fixtures'; // כלים משותפים

test.describe('מסך הבית', () => {
  test('נטען עם פריטים מפורסמים ופינות, בלי שגיאות ובלי ספירת כניסה', async ({ page, guard, request }) => {
    const published = await getPublishedAnon(request);                     // מה שהקהל רשאי לראות (ישר מהמסד)
    const corners = await getCornersAnon(request);                         // כל הפינות הגלויות
    expect(published.length, 'יש לפחות פריט מפורסם אחד').toBeGreaterThan(0); // אחרת אין מה לבדוק

    await openApp(page);                                                   // פותחים את הבית
    await waitHomeReady(page);                                             // מחכים לפינות
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('הקהילה של נחמי'); // כותרת הבית

    const cards = page.locator('.strip a.card');                           // כרטיסי "חדש"
    const main = (id: string | null) => { const c = corners.find((x) => x.id === id); return c?.parent_id ? corners.find((x) => x.id === c.parent_id)?.title : c?.title; }; // הפינה הראשית
    const own = ['נחמית', 'טיפים לבית', 'מתכונים'], rows = [0, 0, 0, 0];                                                // נחמית / מתכונים / השאר
    for (const p of published.slice(0, 40)) rows[(own.indexOf(main(p.corner_id) ?? '') + 4) % 4]++;
    await expect(cards).toHaveCount(rows.reduce((n, r) => n + Math.min(10, r), 0)); // עד 10 בכל שורה
    await expect(cards.first()).toBeVisible();
    const ids = hrefIds(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href'))), '#/i/'); // המזהים בכרטיסים
    const allowed = new Set(published.map((p) => p.id));                   // מה שמותר להציג
    for (const id of ids) expect(allowed.has(id), `פריט ${id} מוצג אבל לא מפורסם`).toBe(true); // אין פריט "זר"

    const top = corners.filter((c) => !c.parent_id);                       // רק פינות ראשיות
    const links = page.locator('nav[aria-label="פינות"] a');               // הפינות במסך
    await expect(links).toHaveCount(top.length);                           // אותה כמות
    for (const c of top) await expect(links.filter({ hasText: c.title })).toHaveCount(1); // כל פינה מופיעה פעם אחת

    await expect(page.getByRole('link', { name: /פרסום בקהילה/ })).toHaveAttribute('href', '#/publish'); // כפתור הפרסום
    await page.waitForLoadState('networkidle');                            // מחכים שכל הבקשות יסתיימו
    expect(guard.tracked, 'ספירת כניסה לא נשלחת מ-localhost').toEqual([]); // track() לא רץ במחשב
    expect(guard.blocked, 'אין ניסיון כתיבה').toEqual([]);                 // שום כתיבה למסד
    expect(guard.consoleErrors, 'אין שגיאות בקונסול').toEqual([]);         // קונסול נקי
    expect(guard.failed, 'אין בקשות שנכשלו').toEqual([]);                  // רשת נקייה
  });

  test('הבקשות לפריטים מסננות מפורסמים בתוקף בלבד', async ({ page }) => {
    const urls: string[] = [];                                             // כל בקשות הפריטים
    page.on('request', (r) => { if (r.url().includes('/rest/v1/items')) urls.push(decodeURIComponent(r.url())); }); // אוספים
    await openApp(page);                                                   // פותחים את הבית
    await waitHomeReady(page);                                             // מחכים לטעינה
    await expect.poll(() => urls.length).toBeGreaterThan(0);               // לפחות בקשה אחת יצאה
    for (const u of urls) {                                                // כל בקשה:
      expect(u).toContain('status=eq.published');                          // רק מפורסמים
      // תאריך סיום: לקהל המסד עצמו מסתיר מה שפג (RLS) – נבדק ב-data.spec.ts; הצוות מסנן גם בבקשה (api.ts live())
    }
  });
});

test.describe('חיפוש', () => {
  test('מחזיר את אותן תוצאות כמו המסד', async ({ page, request }) => {
    const term = 'מתכון';                                                  // מילה שקיימת בכותרות
    const expected = await anon<{ id: string }>(request, `items?select=id&status=eq.published&title=ilike.*${encodeURIComponent(term)}*`); // מה שהמסד מחזיר
    expect(expected.length, 'יש תוצאות במסד').toBeGreaterThan(0);          // אחרת הבדיקה לא אומרת כלום

    await openApp(page);                                                   // הבית
    await waitHomeReady(page);                                             // טעון
    await page.getByRole('searchbox', { name: 'חיפוש בכל האפליקציה' }).fill(term); // מקלידים
    await expect(page.getByRole('heading', { name: 'תוצאות' })).toBeVisible(); // עברנו למצב חיפוש
    const cards = page.locator('section .grid a.card');                    // כרטיסי התוצאות
    await expect(cards).toHaveCount(expected.length);                      // אותה כמות
    const ids = hrefIds(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href'))), '#/i/'); // המזהים במסך
    expect(new Set(ids)).toEqual(new Set(expected.map((e) => e.id)));      // בדיוק אותם פריטים
    for (const t of await cards.locator('.title').allTextContents()) expect(t).toContain(term); // כל כותרת מכילה את המילה
  });

  test('מצב "לא נמצא", ואות אחת לא מחפשת', async ({ page }) => {
    await openApp(page);                                                   // הבית
    await waitHomeReady(page);                                             // טעון
    const box = page.getByRole('searchbox', { name: 'חיפוש בכל האפליקציה' }); // שדה החיפוש
    await box.fill('קקזזפפ');                                              // מילה שלא קיימת
    await expect(page.getByText('לא נמצא. נסו מילה אחרת')).toBeVisible();  // הודעת "לא נמצא"
    await expect(page.locator('section .grid a.card')).toHaveCount(0);     // אין כרטיסים
    await box.fill('מ');                                                   // אות אחת
    await expect(page.getByRole('heading', { name: 'הפינות' })).toBeVisible(); // חוזרים למסך הרגיל
    await expect(page.getByRole('heading', { name: 'תוצאות' })).toHaveCount(0); // בלי "תוצאות"
    await box.fill('');                                                    // מנקים
    await expect(page.getByRole('heading', { name: 'הפינות' })).toBeVisible(); // מסך רגיל
  });
});
