// בדיקות מסכי הצוות וכניסת הצוות – מנקודת המבט של אורחת לא מחוברת (בלי להיכנס אף פעם):
// כל מסכי הניהול מעבירים ל-#/login, ניהול הלקוחות (crm/) מציג מסך "צריך להתחבר",
// תיבת הדבקת הקישור דוחה זבל, וקישור כניסה מזויף מציג "הקישור כבר שומש" ומנקה את הכתובת.
// פניות לכניסה (auth) לעולם לא יוצאות לשרת: השומר חוסם אותן, ובבדיקות שצריכות תשובה – עונים תשובה מדומה בדפדפן.
import { test, expect, openApp, REST } from './fixtures';                           // כלים משותפים
import type { Page } from '@playwright/test';                                  // תיאור דף

const STAFF_ROUTES = ['review', 'upload', 'library', 'requests', 'stats', 'team']; // כל מסכי הצוות

async function fakeExpiredVerify(page: Page, hits: string[]) {                 // תשובה מדומה ל"אימות קישור" (לא יוצא לשרת)
  await page.route('**/auth/v1/verify**', (r) => {                             // כל ניסיון אימות
    hits.push(r.request().url());                                              // רושמים שהיה ניסיון
    return r.fulfill({                                                         // עונים כמו Supabase על קישור שפג
      status: 403, contentType: 'application/json',
      body: JSON.stringify({ code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }),
    });
  });
}

test.describe('מסכי צוות לאורחת', () => {
  for (const r of STAFF_ROUTES) {                                              // לכל מסך צוות
    test(`#/admin/${r} מעביר לכניסה`, async ({ page, guard }) => {
      await openApp(page, `/admin/${r}`);                                      // מנסים להיכנס
      await expect(page).toHaveURL(/#\/login$/);                               // הועברנו לכניסה
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('כניסת צוות'); // מסך הכניסה
      expect(guard.blocked, 'אין פנייה לכניסה/כתיבה').toEqual([]);             // לא נוסתה שום פעולה
    });
  }

  test('crm/ מציג מסך "צריך להתחבר" ולא מביא נתוני לקוחות', async ({ page, guard }) => {
    const crmReads: string[] = [];                                             // בקשות לנתוני הלקוחות
    page.on('request', (r) => { if (r.url().includes('/rest/v1/crm_docs')) crmReads.push(r.url()); }); // אוספים
    await page.goto('crm/');                                                   // ניהול הלקוחות
    await expect(page.getByText('ניהול הלקוחות פתוח רק לצוות. צריך להתחבר קודם')).toBeVisible(); // מסך החסימה
    const login = page.getByRole('link', { name: 'כניסת צוות' });              // הכפתור לכניסה
    await expect(login).toHaveAttribute('href', '../#/login');                 // מצביע לכניסה באפליקציה
    expect(crmReads, 'אורחת לא מבקשת נתוני לקוחות').toEqual([]);               // לא נשלפו לקוחות
    expect(guard.blocked).toEqual([]);                                         // שום כתיבה
    await login.click();                                                       // לוחצים
    await expect(page).toHaveURL(/\/nechami-app\/#\/login$/);                  // הגענו לכניסת הצוות
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('כניסת צוות'); // המסך הנכון
  });

  test('studio/ מציג מסך "צריך להתחבר" ולא את המנעול של גוגל', async ({ page, guard }) => {
    await page.goto('studio/');                                                // סטודיו העריכה
    await expect(page.getByText('הסטודיו פתוח רק לצוות. צריך להתחבר קודם')).toBeVisible(); // מסך החסימה של הגשר
    await expect(page.locator('#lock')).toBeHidden();                          // המנעול הישן (גוגל) לא מוצג
    const login = page.locator('#stBlock').getByRole('link', { name: 'כניסת צוות' }); // הכפתור לכניסה
    await expect(login).toHaveAttribute('href', '../#/login');                 // מצביע לכניסה באפליקציה
    expect(guard.blocked).toEqual([]);                                         // שום כתיבה / כניסה
    expect(guard.consoleErrors).toEqual([]);                                   // בלי שגיאות
    await login.click();                                                       // לוחצים
    await expect(page).toHaveURL(/\/nechami-app\/#\/login$/);                  // הגענו לכניסת הצוות
  });
});

// ---------- סטודיו לצוות: כניסה מדומה בדפדפן בלבד (טוקן מזויף בזיכרון + תשובה מדומה לטבלת staff). שום דבר לא יוצא לשרת הכניסה ----------
test.describe('סטודיו לצוות (כניסה מדומה)', () => {
  const UID = '00000000-0000-4000-8000-000000000abc';                         // משתמש שלא קיים במסד
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url'); // קידוד JWT
  const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף – תוקף רחוק, אין רענון
  const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }; // כמו ש-Supabase שומר

  async function fakeStaff(page: Page, role: string | null) {                  // "מחובר" עם תפקיד מסוים (או בלי תפקיד)
    const ref = new URL(REST).hostname.split('.')[0];                          // מזהה הפרויקט (שם המפתח בזיכרון)
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify(SESSION)]); // כניסה שמורה מזויפת
    await page.route('**/rest/v1/staff**', (r) => {                            // התשובה של טבלת staff – מדומה
      const one = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object'); // שורה אחת או רשימה
      const row = role ? { role, display_name: 'בדיקה' } : null;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(one ? row : row ? [row] : []) });
    });
  }

  test('איש צוות רואה את הסטודיו, וסדרות pool נטענות מהאחסון של האפליקציה (לא מ-GitHub)', async ({ page, guard }) => {
    const rel: string[] = [];                                                  // בקשות pool/ יחסיות (אסור)
    page.on('request', (r) => { if (r.url().includes('/nechami-app/studio/pool/')) rel.push(r.url()); });
    await fakeStaff(page, 'editor');                                           // עורך
    await page.goto('studio/');
    await expect(page.locator('#hEdit')).toBeVisible();                        // מסך הבית של הסטודיו
    await expect(page.locator('#stBlock')).toHaveCount(0);                     // בלי מסך חסימה
    await expect(page.locator('#lock')).toBeHidden();                          // בלי המנעול של גוגל
    await expect(page.locator('#toApp')).toHaveAttribute('href', '../#/');     // כפתור חזרה לאפליקציה
    expect(await page.evaluate(() => (window as unknown as { __studioStaff: { role: string } }).__studioStaff.role)).toBe('editor'); // התפקיד הגיע מהגשר
    const gh: string[] = []; page.on('request', (r) => { if (r.url().includes('github.io/nechami-studio/pool/')) gh.push(r.url()); }); // GitHub של יודי – אסור
    const pool = page.waitForRequest((r) => r.url().startsWith('https://iaexoqubblgancpjhbgz.supabase.co/storage/v1/object/public/pool/')); // הדלי הציבורי של האפליקציה
    await page.locator('#hReady').click();                                     // "סרטונים מוכנים" – מביא סדרות מ-pool
    await pool;                                                                // יצאה בקשה בכתובת המלאה
    expect(rel, 'אין בקשות pool/ יחסיות').toEqual([]);
    expect(gh, 'אין בקשות pool ל-GitHub').toEqual([]);
    expect(guard.blocked).toEqual([]);                                         // שום כתיבה / כניסה
  });

  test('בסטודיו אין כפילות: ספרייה, אישורים וכניסות נמצאים רק באפליקציה', async ({ page }) => {
    await fakeStaff(page, 'admin');                                            // נחמי
    await page.goto('studio/');
    await expect(page.locator('#hEdit')).toBeVisible();                        // הסטודיו עצמו פתוח
    for (const b of ['#hLib', '#hApprove', '#hStats']) await expect(page.locator(b)).toBeHidden();
    await expect(page.locator('#toApp')).toBeVisible();                        // הדרך חזרה לאפליקציה
  });

  test('מחובר שאינו בצוות – חסום', async ({ page, guard }) => {
    await fakeStaff(page, null);                                               // אין שורה בטבלת staff
    await page.goto('studio/');
    await expect(page.getByText('אין לך גישה לסטודיו. נחמי יכולה לתת גישה')).toBeVisible(); // מסך החסימה
    await expect(page.locator('#stBlock').getByRole('link', { name: 'חזרה לאפליקציה' })).toHaveAttribute('href', '../#/');
    expect(guard.blocked).toEqual([]);
  });
});

test.describe('כניסה עם גוגל', () => {
  // חלון Google מדומה + תשובת שרת מדומה. שום דבר לא יוצא לגוגל או לשרת.
  async function fake(page: Page, status: number, body: object, sent: string[]) {
    await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body:
      'window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:()=>{window.gScope=c.scope;c.callback({access_token:"tok"})}})}}}' })); // החלון "מאשר" מיד
    await page.route('**/functions/v1/staff-google', (r) => {                  // השרת
      if (r.request().method() === 'POST') sent.push(r.request().postData() ?? ''); // מה נשלח
      return r.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    });
  }

  test('חשבון שלא בצוות: הודעה ברורה, ומבקשים מגוגל מייל בלבד', async ({ page }) => {
    const sent: string[] = [];
    await fake(page, 403, { error: 'not_staff' }, sent);
    await openApp(page, '/login');
    await page.getByRole('button', { name: 'כניסה עם גוגל' }).click();
    await expect(page.getByRole('alert')).toContainText('החשבון הזה לא ברשימת הצוות'); // הודעה ברורה
    expect(JSON.parse(sent[0])).toEqual({ token: 'tok' });                     // נשלח רק האישור של גוגל
    expect(await page.evaluate(() => (window as unknown as { gScope: string }).gScope)).toBe('openid email'); // בלי דרייב
  });

  test('חשבון צוות: האסימון מהשרת נשלח לאימות', async ({ page }) => {
    const hits: string[] = [];
    await fakeExpiredVerify(page, hits);                                       // אימות מדומה
    await fake(page, 200, { t: 'hash', ty: 'magiclink' }, []);
    await openApp(page, '/login');
    await page.getByRole('button', { name: 'כניסה עם גוגל' }).click();
    await expect(page.getByRole('alert')).toHaveText('הכניסה לא הצליחה. נסו שוב'); // האימות המדומה נכשל → הודעה
    expect(hits).toHaveLength(1);                                              // הגענו לאימות
  });
});

test.describe('מסך הכניסה', () => {
  test('תיבת הדבקת הקישור דוחה טקסט שאינו קישור כניסה', async ({ page, guard }) => {
    await openApp(page, '/login');                                             // מסך הכניסה
    await page.getByRole('button', { name: 'כניסה בדרך אחרת' }).click();       // פותחים את הדרכים האחרות
    await page.getByRole('button', { name: /להדביק כאן את הקישור/ }).click();  // פותחים את תיבת ההדבקה
    const box = page.getByRole('textbox', { name: 'הקישור מהוואטסאפ' });       // התיבה
    for (const junk of ['שלום', 'https://example.com/?x=1', 'https://b4120133-hue.github.io/nechami-app/?t=&ty=magiclink']) { // זבל מכמה סוגים
      await box.fill(junk);                                                    // מדביקים
      await page.getByRole('button', { name: 'כניסה עם הקישור' }).click();     // מנסים
      await expect(page.getByRole('alert')).toHaveText('זה לא נראה כמו קישור כניסה. מעתיקים את כל הקישור מהוואטסאפ'); // נדחה
    }
    expect(guard.blocked, 'זבל לא נשלח לשרת').toEqual([]);                     // בלי פנייה לכניסה
  });

  test('קישור בפורמט נכון אבל ישן: הודעה ברורה (תשובה מדומה, בלי שרת)', async ({ page }) => {
    const hits: string[] = [];                                                 // ניסיונות אימות
    await fakeExpiredVerify(page, hits);                                       // תשובה מדומה
    await openApp(page, '/login');                                             // מסך הכניסה
    await page.getByRole('button', { name: 'כניסה בדרך אחרת' }).click();       // פותחים את הדרכים האחרות
    await page.getByRole('button', { name: /להדביק כאן את הקישור/ }).click();  // תיבת ההדבקה
    await page.getByRole('textbox', { name: 'הקישור מהוואטסאפ' }).fill('https://b4120133-hue.github.io/nechami-app/?t=pkce_bogus&ty=magiclink#/'); // קישור מזויף
    await page.getByRole('button', { name: 'כניסה עם הקישור' }).click();       // מנסים
    await expect(page.getByRole('alert')).toHaveText('הקישור כבר שומש או שעבר זמנו. בקשו קישור חדש'); // הודעה ברורה
    expect(hits).toHaveLength(1);                                              // נוסה אימות אחד (שנענה בדפדפן)
    expect(decodeURIComponent(hits[0])).toContain('/auth/v1/verify');          // לנקודת האימות
  });

  test('קישור כניסה מזויף בכתובת: הודעת "שומש/פג" והכתובת מתנקה', async ({ page }) => {
    const hits: string[] = [];                                                 // ניסיונות אימות
    await fakeExpiredVerify(page, hits);                                       // תשובה מדומה
    await page.goto('./?t=x&ty=magiclink#/login');                             // כמו לחיצה על קישור ישן מוואטסאפ
    const notice = page.locator('.link-notice');                               // ההודעה בראש המסך
    await expect(notice).toContainText('קישור הכניסה כבר שומש או שעבר זמנו. בקשו קישור חדש'); // ההודעה
    await expect(notice).toHaveAttribute('role', 'alert');                     // שגיאה – מוכרזת מיד לקוראי מסך
    expect(page.url()).toMatch(/\/nechami-app\/#\/login$/);                    // נשארנו בכניסה, בלי ?t=…
    expect(new URL(page.url()).search).toBe('');                               // הכתובת נוקתה
    expect(hits).toHaveLength(1);                                              // ניסיון אימות אחד
    await notice.getByRole('button', { name: 'סגירת ההודעה' }).click();        // ✕ סוגר (גם במקלדת)
    await expect(notice).toHaveCount(0);                                       // נעלמה
  });

  test('טופס המייל לא שולח כתובת לא תקינה', async ({ page, guard }) => {
    await openApp(page, '/login');                                             // מסך הכניסה
    await page.getByRole('button', { name: 'כניסה בדרך אחרת' }).click();       // פותחים את הדרכים האחרות
    const email = page.getByRole('textbox', { name: 'המייל שלך' });            // שדה המייל
    await expect(email).toHaveAttribute('type', 'email');                      // מקלדת מייל
    await page.getByRole('button', { name: 'שליחת מייל כניסה' }).click();      // ריק
    await email.fill('not-an-email');                                          // כתובת לא תקינה
    await page.getByRole('button', { name: 'שליחת מייל כניסה' }).click();      // מנסים
    expect(await email.evaluate((i: HTMLInputElement) => i.validity.valid)).toBe(false); // הדפדפן עוצר
    expect(guard.blocked, 'לא נשלח מייל').toEqual([]);                         // שום פנייה לשרת הכניסה
  });
});
