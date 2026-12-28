// מיון סרטונים (בקשת יודי ונחמי, 16.12) ונעיצת כללים/תבנית בראש פינה. הכול מדומה בדפדפן.
import { test, expect, REST, pickCorner } from './fixtures';
import type { Page } from '@playwright/test';

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const C = (n: number, title: string) => ({ id: id(n), title, icon: '⭐', sort: n, parent_id: null, is_public: true, keywords: [], drive_folder_id: null });
const CORNERS = [C(1, 'מתכונים'), C(2, 'שידוכים')];
const V = (n: number, title: string, more: object = {}) => ({ id: id(n), title, corner_id: null, kind: 'video', status: 'draft', source: 'sort', storage_path: null, thumb_path: null,
  created_at: '2026-12-16T08:00:00Z', updated_at: '2026-12-16T08:00:00Z', published_to: [], size_bytes: 1000 + n, ...more });

async function asStaff(page: Page) {                                       // מחוברים כצוות (מדומה)
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'), uid = id(99);
  const s = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${new URL(REST).hostname.split('.')[0]}-auth-token`, JSON.stringify(s)]);
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/rest/v1/staff**', (r) => r.fulfill({ json: (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object') ? { role: 'admin', display_name: 'בדיקה' } : [{ role: 'admin', display_name: 'בדיקה' }] }));
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
}

test('למיון: רשת של תמונות קטנות → בוחרים סרטון → שם + פינה → נשמר; זבל → הוסר; וכשנגמר – הודעה', async ({ page }) => {
  await asStaff(page);                                                     // מחוברים כנחמי
  const queue = [V(2, 'IMG_0002.mp4'), V(1, 'IMG_0001.mp4')];              // מה שמחכה (החדש ראשון)
  const patches: Record<string, unknown>[] = [];                           // השינויים שנשלחו
  await page.route('**/rest/v1/items**', (r) => {
    const req = r.request(), q = new URL(req.url()).searchParams;
    if (req.method() === 'PATCH') { patches.push(req.postDataJSON()); const gone = q.get('id')?.replace('eq.', ''); queue.splice(queue.findIndex((x) => x.id === gone), 1); return r.fulfill({ status: 204, body: '' }); }
    if (req.method() === 'HEAD') return r.fulfill({ status: 200, headers: { 'content-range': `0-0/${queue.length}` }, body: '' });
    if (q.get('source') === 'eq.sort') { expect(q.get('order')).toBe('created_at.desc'); return r.fulfill({ json: queue }); } // הכול, החדשים ראשונים
    return r.fulfill({ json: [] });                                        // השם לא תפוס
  });
  await page.goto('./#/admin/sort');
  await expect(page.getByText('2 סרטונים מחכים למיון')).toBeVisible();    // הספירה
  await expect(page.locator('.sort-grid li')).toHaveCount(2);              // שתי תמונות קטנות
  await expect(page.locator('.sort-grid li').first()).toContainText('IMG 0002'); // החדש ראשון
  await page.getByRole('button', { name: 'IMG 0001' }).click();            // בוחרים דווקא את השני
  await expect(page.getByLabel('שם הסרטון')).toHaveValue('IMG 0001');    // נפתח הנכון
  await expect(page.getByRole('button', { name: 'לשמור בפינה' })).toBeDisabled(); // קודם בוחרים פינה
  await page.getByLabel('שם הסרטון').fill('עוגת שמרים');
  await pickCorner(page, 'לאיזו פינה?', ['מתכונים']);
  await page.getByRole('button', { name: 'לשמור בפינה' }).click();
  await expect(page.getByRole('status')).toContainText('נשמר ✓ בספרייה, בפינה מתכונים');
  expect(patches[0]).toMatchObject({ corner_id: id(1), title: 'עוגת שמרים' });
  await expect(page.locator('.sort-grid li')).toHaveCount(1);              // חזרנו לרשת – נשאר אחד
  await page.getByRole('button', { name: 'IMG 0002' }).click();
  await page.getByRole('button', { name: '→ חזרה לכל הסרטונים' }).click(); // אפשר לחזור בלי לעשות כלום
  await expect(page.locator('.sort-grid li')).toHaveCount(1);
  await page.getByRole('button', { name: 'IMG 0002' }).click();
  await page.getByRole('button', { name: 'לזבל' }).click();
  await expect(page.getByRole('status')).toContainText('הועבר לזבל');
  expect(patches[1]).toMatchObject({ status: 'archived' });
  await expect(page.getByText('אין סרטונים שמחכים למיון')).toBeVisible();
});

test('העלאה למיון: סרטון שכבר עלה פעם – מדלגים עליו ולא מעלים שוב', async ({ page }) => {
  await asStaff(page);
  let posted = 0;
  await page.route('**/rest/v1/items**', (r) => { if (r.request().method() === 'POST') posted++; return r.fulfill({ json: [{ id: id(5) }] }); }); // כבר יש פריט באותו גודל
  await page.goto('./#/admin/sort-upload');
  await page.locator('input[type=file]').setInputFiles({ name: 'old.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(2048) });
  await expect(page.locator('.sort-up li')).toContainText('כבר הועלה בעבר');
  await expect(page.getByRole('status')).toContainText('1 כבר היו');
  expect(posted).toBe(0);
});

test('נעוץ: הכללים מופיעים ראשונים בפינה עם תווית 📌, והבקשה ממיינת לפי נעוץ', async ({ page }) => {
  let order = '';
  await page.route('**/rest/v1/corners**', (r) => r.fulfill({ json: CORNERS }));
  await page.route('**/rest/v1/items**', (r) => {
    const q = new URL(r.request().url()).searchParams; if (q.get('order')) order = q.get('order')!;
    return r.fulfill({ json: [
      { id: id(21), title: '📌 שידוכים 1: מה שולחים אליי', corner_id: id(2), kind: 'text', status: 'published', source: 'upload', body: 'כללים', pinned: true, published_at: '2026-12-01T08:00:00Z', created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', published_to: [] },
      { id: id(22), title: 'כרטיס חדש', corner_id: id(2), kind: 'text', status: 'published', source: 'upload', body: 'x', pinned: false, published_at: '2026-12-15T08:00:00Z', created_at: '2026-12-15T08:00:00Z', updated_at: '2026-12-15T08:00:00Z', published_to: [] },
    ] });
  });
  await page.goto(`./#/c/${id(2)}`);
  await expect(page.locator('a.card').first()).toContainText('שידוכים 1');
  await expect(page.locator('a.card').first()).toContainText('נעוץ');
  expect(order).toMatch(/^pinned\.desc/);
});
