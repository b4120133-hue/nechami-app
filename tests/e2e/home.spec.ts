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

    await expect(page.locator('a.card')).toHaveCount(0);                   // מה שחדש לא מפוזר בבית

    const top = corners.filter((c) => !c.parent_id);                       // רק פינות ראשיות
    const links = page.locator('nav[aria-label="פינות"] a');               // הפינות במסך
    await expect(links).toHaveCount(top.length + 1);                       // כולן, ועוד "חדש"
    await expect(links.first()).toHaveAttribute('href', '#/new');          // "חדש" ראשונה
    for (const c of top) await expect(links.filter({ hasText: c.title }).first()).toBeVisible(); // כל פינה מופיעה

    await expect(page.getByRole('link', { name: /פרסום בקהילה/ })).toHaveAttribute('href', '#/publish'); // כפתור הפרסום
    await page.waitForLoadState('networkidle');                            // מחכים שכל הבקשות יסתיימו
    expect(guard.tracked, 'ספירת כניסה לא נשלחת מ-localhost').toEqual([]); // track() לא רץ במחשב
    expect(guard.blocked, 'אין ניסיון כתיבה').toEqual([]);                 // שום כתיבה למסד
    expect(guard.consoleErrors, 'אין שגיאות בקונסול').toEqual([]);         // קונסול נקי
    expect(guard.failed, 'אין בקשות שנכשלו').toEqual([]);                  // רשת נקייה
  });

  test('"חדש": מה שפורסם ב-24 השעות האחרונות, החדש ביותר ראשון', async ({ page, request }) => {
    const top = await anon<{ published_at: string; off_new: boolean }>(request, 'items?select=published_at,off_new&status=eq.published&order=published_at.desc&limit=40'); // מה שהבית מביא
    const day = top.filter((i) => !i.off_new && Date.now() - Date.parse(i.published_at) < 24 * 3600e3); // רק היממה האחרונה
    await openApp(page);
    await page.locator('nav[aria-label="פינות"] a').first().click();       // "חדש"
    await expect(page.getByRole('heading', { level: 1 })).toContainText('חדש');
    const cards = page.locator('.new-page .grid a.card');                         // הקופסאות של "חדש"
    await expect(cards).toHaveCount(day.length);                           // בדיוק מה שעלה ביממה האחרונה
    const ids = hrefIds(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href'))), '#/i/');
    const at = new Map((await anon<{ id: string; published_at: string }>(request, 'items?select=id,published_at&status=eq.published')).map((i) => [i.id, i.published_at]));
    const times = ids.map((id) => Date.parse(at.get(id)!));                // מותר להציג, ולפי הסדר
    expect(times).toEqual([...times].sort((a, b) => b - a));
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
  test('מחזיר את אותן תוצאות כמו המסד (כל מילה בנפרד, בשם ובטקסט)', async ({ page, request }) => {
    const term = 'טריק';                                                   // מילה שקיימת (ובלי אות-שימוש בהתחלה)
    const or = encodeURIComponent(`(title.ilike.*${term}*,body.ilike.*${term}*)`);
    const expected = await anon<{ id: string }>(request, `items?select=id&status=eq.published&or=${or}`); // מה שהמסד מחזיר
    expect(expected.length, 'יש תוצאות במסד').toBeGreaterThan(0);          // אחרת הבדיקה לא אומרת כלום

    await openApp(page);                                                   // הבית
    await waitHomeReady(page);                                             // טעון
    await page.getByRole('searchbox', { name: 'חיפוש בכל האפליקציה' }).fill(term); // מקלידים
    await expect(page.getByRole('heading', { name: 'תוצאות' })).toBeVisible(); // עברנו למצב חיפוש
    const cards = page.locator('section .grid a.card');                    // כרטיסי התוצאות
    await expect(cards).toHaveCount(Math.min(expected.length, 40));        // אותה כמות (עד 40)
    const ids = hrefIds(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href'))), '#/i/'); // המזהים במסך
    const all = new Set(expected.map((e) => e.id)); for (const i of ids) expect(all.has(i)).toBe(true); // כולם מהמסד
  });

  test('משפט שלם מוצא לפי מילים: "מנקים כלי כסף" → סרטון כלי הכסף ראשון', async ({ page }) => { // בקשת נחמי 17.12
    await openApp(page);
    await waitHomeReady(page);
    await page.getByRole('searchbox', { name: 'חיפוש בכל האפליקציה' }).fill('איך מנקים כלי כסף');
    await expect(page.locator('section .grid a.card .title').first()).toContainText('כסף');
  });

  test('מצב "לא נמצא", ואות אחת לא מחפשת', async ({ page }) => {
    await openApp(page);                                                   // הבית
    await waitHomeReady(page);                                             // טעון
    const box = page.getByRole('searchbox', { name: 'חיפוש בכל האפליקציה' }); // שדה החיפוש
    await box.fill('קקזזפפ');                                              // מילה שלא קיימת
    await expect(page.getByText('לא נמצא. נסו מילה אחרת')).toBeVisible();  // הודעת "לא נמצא"
    await expect(page.locator('section .grid a.card')).toHaveCount(0);     // אין כרטיסים
    await box.fill('מ');                                                   // אות אחת
    await expect(page.getByRole('heading', { name: 'לראות וליהנות' })).toBeVisible(); // חוזרים למסך הרגיל
    await expect(page.getByRole('heading', { name: 'תוצאות' })).toHaveCount(0); // בלי "תוצאות"
    await box.fill('');                                                    // מנקים
    await expect(page.getByRole('heading', { name: 'לראות וליהנות' })).toBeVisible(); // מסך רגיל
  });
});
