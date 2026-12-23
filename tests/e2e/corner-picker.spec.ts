// בחירת פינה ב"להעלות" כמו בדף הבית – קבוצות, תיקיות, ותיקיית "מוסתרות מהקהל" (בקשה 24.12). הכול מדומה בדפדפן.
import { test, expect, REST, pickCorner } from './fixtures';                // כלים משותפים
import type { Page } from '@playwright/test';

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`; // מזהה קבוע
const C = (n: number, title: string, parent: number | null = null, is_public = true) => ({ id: id(n), title, icon: '⭐', sort: n, parent_id: parent ? id(parent) : null, is_public, keywords: [], drive_folder_id: null }); // פינה
const CORNERS = [                                                          // כמו המבנה האמיתי, בקטן
  C(1, 'מתכונים'), C(2, 'מתכונים של נחמי', 1), C(3, 'חלבי', 1), C(4, 'פרווה', 1),
  C(5, 'פרסומים והמלצות'), C(6, 'מפרסמים', 5), C(7, 'דבי וולף', 6, false), C(8, 'לבלו', 6),
  C(9, 'נחמית'), C(10, 'מתכונים', 9, false), C(11, 'ניקיון', 9),          // פינה מוסתרת בתוך פינה גלויה
  C(12, 'חומרי מקור', null, false), C(13, 'דבי וולף', 12, false), C(14, 'לבלו', 12, false), // אותם שמות – פינות אחרות
  C(15, 'חידות'), C(16, 'חגים'), C(17, 'פסח', 16),
];

async function asStaff(page: Page) {                                       // מחוברים כצוות (מדומה)
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), uid = id(99);
  const s = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(s)]);
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'בדיקה' } : [{ role: 'admin', display_name: 'בדיקה' }] }));
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
}

test('להעלות: פינה בתוך תיקייה בתוך תיקייה, שביל ברור, ואפשר להחליף', async ({ page }) => {
  await asStaff(page);
  await page.goto('./#/admin/upload');
  const box = page.getByRole('group', { name: 'לאיזו פינה?' });            // הבוחר
  await expect(box.getByRole('heading', { name: 'לראות וליהנות' })).toBeVisible(); // הקבוצות של דף הבית
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/picker-top.png`, fullPage: true });
  await box.getByRole('button', { name: 'פרסומים והמלצות', exact: true }).click(); // תיקייה
  await box.getByRole('button', { name: 'מפרסמים', exact: true }).click();          // ועוד תיקייה
  await expect(box.getByRole('button', { name: 'לבלו', exact: true })).toBeVisible();
  await expect(box.getByRole('button', { name: 'דבי וולף', exact: true })).toHaveCount(0); // מוסתרת – רק בתיקייה שלה
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/picker-folder.png`, fullPage: true });
  await box.getByRole('button', { name: '→ חזרה' }).click();                 // רמה אחת למעלה
  await expect(box.getByRole('button', { name: 'לבחור את "פרסומים והמלצות" עצמה' })).toBeVisible();
  await box.getByRole('button', { name: 'מפרסמים', exact: true }).click();
  await box.getByRole('button', { name: 'לבלו', exact: true }).click();     // בוחרים
  await expect(box).toHaveAttribute('data-value', id(8));
  await expect(box).toContainText('פרסומים והמלצות ← מפרסמים ← לבלו');     // השביל
  await pickCorner(page, 'לאיזו פינה?', ['מתכונים', '.']);                  // מחליפים: הפינה הראשית עצמה
  await expect(box).toHaveAttribute('data-value', id(1));
});

test('להעלות: מוסתרות מהקהל – בתיקייה משלהן בסוף, ואפשר לבחור אותן', async ({ page }) => {
  await asStaff(page);
  await page.goto('./#/admin/upload');
  const box = page.getByRole('group', { name: 'לאיזו פינה?' });
  await box.getByRole('button', { name: 'נחמית', exact: true }).click();     // פינה גלויה: רק המשנה הגלויות
  await expect(box.getByRole('button', { name: 'ניקיון', exact: true })).toBeVisible();
  await expect(box.getByRole('button', { name: 'מתכונים', exact: true })).toHaveCount(0); // המוסתרת לא כאן
  await box.getByRole('button', { name: '→ חזרה' }).click();
  await expect(box.getByRole('button', { name: 'חומרי מקור', exact: true })).toHaveCount(0); // לא בין הגלויות
  await box.getByRole('button', { name: 'מוסתרות מהקהל', exact: true }).click(); // התיקייה האחרונה
  const tiles = box.locator('.corners').last().getByRole('button');          // מה שבפנים
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/picker-hidden.png`, fullPage: true }); // תיקיית המוסתרות
  await expect(tiles).toHaveText([/דבי וולף.*בתוך פרסומים והמלצות ← מפרסמים/, /מתכונים.*בתוך נחמית/, /חומרי מקור/]); // שלושת הענפים המוסתרים, עם המקום שלהם
  await box.getByRole('button', { name: 'חומרי מקור', exact: true }).click(); // בתוך מוסתרת – הכול
  await expect(box.getByRole('button', { name: 'דבי וולף', exact: true })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/picker-hidden-inside.png`, fullPage: true }); // בתוך "חומרי מקור"
  await box.getByRole('button', { name: 'דבי וולף', exact: true }).click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/picker-picked.png`, fullPage: true }); // הבחירה עם השביל
  await expect(box).toHaveAttribute('data-value', id(13));                   // דבי וולף של חומרי מקור (לא של המפרסמים)
  await expect(box).toContainText('חומרי מקור ← דבי וולף');
  await expect(box).toContainText('מוסתרות מהקהל');                         // מסומן שזה מוסתר
});

test('להעלות: כל פינה מופיעה פעם אחת בדיוק, גם כשיש שמות זהים', async ({ page }) => {
  await asStaff(page);
  await page.goto('./#/admin/upload');
  const box = page.getByRole('group', { name: 'לאיזו פינה?' });
  const seen: string[] = [];                                                 // כל המזהים שראינו בכל התיקיות
  async function walk(depth: number) {                                       // עוברים על כל תיקייה
    await expect(box.locator('.cp-tile').first()).toBeVisible();
    const tiles = box.locator('.cp-tile:not(.cp-self)');                     // האריחים (בלי "לבחור את … עצמה")
    const names = await tiles.evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label') ?? '', e.classList.contains('cp-folder') ? '1' : ''])); // שם + האם תיקייה
    for (const [i, [name, folder]] of names.entries()) {
      seen.push(name);                                                       // נספר
      if (!folder) continue;                                                 // פינה רגילה
      await tiles.nth(i).click(); await walk(depth + 1);                     // נכנסים
      await box.getByRole('button', { name: '→ חזרה' }).click();             // ויוצאים
    }
    if (depth > 6) throw new Error('עמוק מדי');                               // הגנה
  }
  await walk(0);
  const real = seen.filter((n) => n !== 'מוסתרות מהקהל');                    // בלי התיקייה המיוחדת
  expect(real.length).toBe(CORNERS.length);                                  // כל הפינות – בדיוק פעם אחת
  expect(real.sort()).toEqual(CORNERS.map((c) => c.title).sort());           // ואותן פינות בדיוק
});

test('להעלות: בחירה בתוך תיקיית המתכונים פותחת את תבנית המתכון, וגם פינה נוספת נבחרת באריחים', async ({ page }) => {
  await asStaff(page);
  await page.goto('./#/admin/upload');
  await pickCorner(page, 'לאיזו פינה?', ['מתכונים', 'חלבי']);              // תת-פינה של מתכונים
  await expect(page.getByLabel('איך להעלות?')).toHaveValue('recipe');        // התבנית נבחרה לבד
  await expect(page.getByText('לסדר בתבנית')).toBeVisible();
  await page.getByRole('button', { name: '+ גם לפינה נוספת' }).click();      // עוד פינה
  await pickCorner(page, 'להוסיף עוד פינה', ['מתכונים', 'פרווה']);
  await expect(page.getByRole('button', { name: 'להוריד את מתכונים ← פרווה' })).toBeVisible(); // נוספה, עם השם המלא
  await expect(page.getByRole('group', { name: 'להוסיף עוד פינה' })).toHaveCount(0); // הבחירה נסגרה
});
