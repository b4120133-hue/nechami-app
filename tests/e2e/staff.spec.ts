// בדיקות מסכי הצוות וכניסת הצוות – מנקודת המבט של אורחת לא מחוברת (בלי להיכנס אף פעם):
// כל מסכי הניהול מעבירים ל-#/login, ניהול הלקוחות (crm/) מציג מסך "צריך להתחבר",
// תיבת הדבקת הקישור דוחה זבל, וקישור כניסה מזויף מציג "הקישור כבר שומש" ומנקה את הכתובת.
// פניות לכניסה (auth) לעולם לא יוצאות לשרת: השומר חוסם אותן, ובבדיקות שצריכות תשובה – עונים תשובה מדומה בדפדפן.
import { test, expect, openApp } from './fixtures';                           // כלים משותפים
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
});

test.describe('מסך הכניסה', () => {
  test('תיבת הדבקת הקישור דוחה טקסט שאינו קישור כניסה', async ({ page, guard }) => {
    await openApp(page, '/login');                                             // מסך הכניסה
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
    const email = page.getByRole('textbox', { name: 'המייל שלך' });            // שדה המייל
    await expect(email).toHaveAttribute('type', 'email');                      // מקלדת מייל
    await page.getByRole('button', { name: 'שליחת מייל כניסה' }).click();      // ריק
    await email.fill('not-an-email');                                          // כתובת לא תקינה
    await page.getByRole('button', { name: 'שליחת מייל כניסה' }).click();      // מנסים
    expect(await email.evaluate((i: HTMLInputElement) => i.validity.valid)).toBe(false); // הדפדפן עוצר
    expect(guard.blocked, 'לא נשלח מייל').toEqual([]);                         // שום פנייה לשרת הכניסה
  });
});
