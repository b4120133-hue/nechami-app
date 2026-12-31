// מתכון בתבנית ומחמאה במסגרת – נחמי לבד, ה-AI מסדר (בקשה 17.12). ה-AI והמסד מדומים בדפדפן.
import { test, expect, REST, TINY_PNG, pickCorner } from './fixtures';
import type { Page } from '@playwright/test';

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const CORNERS = [{ id: id(1), title: 'מתכונים', icon: '🍲', sort: 1, parent_id: null, is_public: true, keywords: [] }, { id: id(2), title: 'מתכונים של נחמי', icon: '💜', sort: 2, parent_id: id(1), is_public: true, keywords: [] },
  { id: id(3), title: 'מחמאות מהקהילה', icon: '💌', sort: 3, parent_id: null, is_public: true, keywords: [] }, { id: id(4), title: 'חידות', icon: '🧩', sort: 4, parent_id: null, is_public: true, keywords: [] }];

async function asStaff(page: Page, ai: object) {                           // מחוברים כצוות; ה-AI עונה תשובה קבועה
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), uid = id(99);
  const s = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(s)]);
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'בדיקה' } : [{ role: 'admin', display_name: 'בדיקה' }] }));
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
  const sent: Record<string, unknown>[] = [];
  await page.route('**/functions/v1/ai-format', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    sent.push(r.request().postDataJSON()); return r.fulfill({ json: { model: 'x', data: ai }, headers: { 'access-control-allow-origin': '*' } });
  });
  return sent;
}

test('מתכון חדש: מדביקים → ה-AI מסדר → אפשר לתקן → תצוגה בתבנית', async ({ page }) => {
  const sent = await asStaff(page, { title: 'עוגת שמרים', subtitle: '', ingredients: ['1 ק"ג קמח', '2 כפות שמרים'], steps: ['לשים בצק.', 'אופים 30 דק\'.'], tip: '', meta: '' });
  await page.goto('./#/admin/recipe-new');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'dish.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.getByLabel('המתכון (להדביק כאן)').fill('עוגת שמרים: קילו קמח, 2 כפות שמרים. לשים ואופים חצי שעה');
  await page.getByRole('button', { name: 'לסדר בתבנית' }).click();
  await expect(page.getByLabel('שם המנה')).toHaveValue('עוגת שמרים');
  expect(sent[0]).toMatchObject({ action: 'recipe' });
  expect(String(sent[0].text)).toContain('קילו קמח');
  await expect(page.locator('.card-prev img')).toHaveCount(1);          // כרטיס אחד בתבנית
  await page.getByLabel('שם המנה').fill('עוגת שמרים של שישי');           // תיקון ידני
  await expect(page.getByLabel('לאיזו קטגוריה לעלות?').locator('option')).toHaveCount(3); // רק פינות המתכונים
  await expect(page.getByLabel('לאיזו קטגוריה לעלות?')).toHaveValue('');  // בלי ברירת מחדל: נחמי בוחרת בכל מתכון (1.1)
  await page.getByLabel('לאיזו קטגוריה לעלות?').selectOption(id(2));      // בוחרים קטגוריה
  await expect(page.getByRole('button', { name: 'לשמור בספרייה' })).toBeEnabled(); // כפתור הטיוטה פעיל
});

test('מחמאה חדשה: צילום → ההודעות בבועות, אפשר להוריד אחת, והפינה נבחרת לבד', async ({ page }) => {
  await asStaff(page, { messages: ['נחמי את מלאך 💛', 'תודה על הכול!'] });
  await page.goto('./#/admin/compliment-new');
  await page.locator('input[type=file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.getByLabel('רק המילים, בבועה מעוצבת').check();               // מצב המילים
  await page.getByRole('button', { name: 'להוציא את ההודעות' }).click();
  await expect(page.getByLabel('הודעה 1')).toHaveValue('נחמי את מלאך 💛');
  await expect(page.getByLabel('הודעה 2')).toHaveValue('תודה על הכול!');
  await page.getByRole('button', { name: 'להוריד את ההודעה הזו' }).nth(1).click();
  await expect(page.getByLabel('הודעה 2')).toHaveCount(0);
  await expect(page.locator('.card-prev img')).toHaveCount(1);
  await expect(page.getByLabel('לאיזו פינה?')).toHaveValue(id(3));       // פינת המחמאות
});

test('מחמאה כמו בוואטסאפ: ה-AI חותך את הצילום, ולחיצה על התצוגה פותחת בגדול', async ({ page }) => {
  const sent = await asStaff(page, { messages: ['בזכותך הפכה לעוגת הבית ❤️'], crops: [{ image: 0, box: [300, 250, 900, 950] }] });
  await page.goto('./#/admin/compliment-new');
  await page.locator('input[type=file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.getByRole('button', { name: 'לחתוך לבד את ההודעה' }).click();
  await expect(page.getByLabel('בלי חיתוך (כל הצילום)')).toBeVisible();   // החיתוך התקבל
  expect(sent[0]).toMatchObject({ action: 'compliment' });
  await page.getByRole('button', { name: 'לראות בגדול: כרטיס 1' }).click();
  await expect(page.getByRole('dialog', { name: 'הכרטיס בגודל מלא' })).toBeVisible();
  await page.getByRole('button', { name: 'לסגור' }).click();
  await expect(page.getByRole('dialog', { name: 'הכרטיס בגודל מלא' })).toHaveCount(0);
});

test('להעלות: בוחרים פינה → נפתחת התבנית שלה (חידה, מתכון), ואין יותר פריטים נפרדים בתפריט', async ({ page }) => { // איחוד 22.12
  await asStaff(page, {});
  await page.goto('./#/admin/upload');
  await pickCorner(page, 'לאיזו פינה?', ['חידות']);                                 // פינה עם תבנית מאושרת (אריח)
  await expect(page.getByLabel('איך להעלות?')).toHaveValue('rid');                     // התבנית נבחרה לבד
  await page.getByLabel(/נוסח החידה/).fill('מה עולה ולא יורד?');                       // ממלאים
  await expect(page.locator('canvas, img').first()).toBeVisible({ timeout: 15000 });   // הכרטיס המוכן
  await pickCorner(page, 'לאיזו פינה?', ['מתכונים', 'מתכונים של נחמי']);          // פינת מתכונים (בתוך התיקייה)
  await expect(page.getByLabel('איך להעלות?')).toHaveValue('recipe');
  await expect(page.getByText('לסדר בתבנית')).toBeVisible();                        // טופס המתכון בתוך "להעלות"
  await page.getByLabel('איך להעלות?').selectOption('file');                           // ואפשר גם קובץ רגיל
  await expect(page.getByText('לפרסם בקהילה')).toBeVisible();
});
