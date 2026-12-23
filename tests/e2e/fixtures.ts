// כלי עזר משותפים לכל בדיקות הקצה-לקצה.
// המסד הוא המסד האמיתי (production), ולכן כל בדיקה רצה עם "שומר" אוטומטי:
// כל בקשה שכותבת משהו ל-Supabase (POST/PATCH/PUT/DELETE), כל פנייה לכניסה (auth) ולפונקציות שרת – נחסמת בדפדפן עצמו
// ונרשמת, כך ששום דבר לא מגיע לשרת. בנוסף השומר אוסף שגיאות קונסול, בקשות שנכשלו וניסיונות "ספירת כניסה".
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'; // הכלים של Playwright
import { SUPABASE_KEY, SUPABASE_URL } from '../../src/config';                              // אותה כתובת ומפתח ציבורי כמו באפליקציה

export { expect };                                                                         // כדי שכל קובץ ייבא מכאן בלבד
export const REST = `${SUPABASE_URL}/rest/v1`;                                             // כתובת הקריאה הישירה למסד

export interface Guard {                                                                   // מה השומר אוסף בכל בדיקה
  blocked: string[];                                                                       // בקשות כתיבה/כניסה שנחסמו (לא הגיעו לשרת)
  consoleErrors: string[];                                                                 // שגיאות בקונסול ושגיאות JS
  failed: string[];                                                                        // בקשות שנכשלו או חזרו עם שגיאה (400 ומעלה)
  tracked: string[];                                                                       // ניסיונות "ספירת כניסה" (rpc/track)
}

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];                                           // שיטות שלא משנות כלום במסד

export const test = base.extend<{ guard: Guard }>({                                        // מרחיבים את test עם השומר
  guard: [async ({ page }, use) => {                                                       // רץ אוטומטית בכל בדיקה
    const g: Guard = { blocked: [], consoleErrors: [], failed: [], tracked: [] };          // רשימות ריקות בהתחלה
    await page.addInitScript(() => { try { if (!localStorage.getItem('nm2:prayer-pop')) localStorage.setItem('nm2:prayer-pop', 'sent'); } catch { /* */ } }); // חלון "שמות לתפילה" כבוי (יש לו בדיקה משלו)
    await page.route(`${SUPABASE_URL}/**`, (route) => {                                    // כל בקשה ל-Supabase עוברת כאן
      const r = route.request();                                                           // הבקשה עצמה
      const url = r.url();                                                                 // הכתובת שלה
      const sign = url.includes('/storage/v1/object/sign/') || url.includes('/rpc/raffle_info'); // קישור חתום לקובץ / "יש הגרלה פתוחה?" – קריאה בלבד, למרות שזה POST
      const write = !READ_METHODS.includes(r.method()) && !sign;                           // האם היא כותבת?
      const risky = url.includes('/auth/v1/') || url.includes('/functions/v1/');           // כניסה / פונקציות שרת (staff-link)
      if (url.includes('/functions/v1/transcribe') && (r.method() === 'OPTIONS' || /"ping"/.test(r.postData() ?? ''))) // הסטודיו שואל "יש תמלול בענן?" – רק בדיקה
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"ready":false}' }); // עונים "לא" בדפדפן
      if (write || risky) {                                                                // כתיבה או כניסה:
        g.blocked.push(`${r.method()} ${url}`);                                            // רושמים
        return route.abort('blockedbyclient');                                             // וחוסמים – לא יוצא מהדפדפן
      }
      return route.continue();                                                             // קריאה רגילה – ממשיכה למסד
    });
    // גוגל מחזיר 429 לתמונות מהדרייב כשהדף רץ מ-localhost (בכתובת האמיתית ב-github.io הן נטענות).
    // לכן בדפדפן מגישים תמונה מקומית קטנה במקומן, והבדיקה שהכתובות האמיתיות עונות נעשית בנפרד (item.spec.ts).
    await page.route('https://lh3.googleusercontent.com/**', (route) =>        // כל תמונה מהדרייב
      route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG })); // תמונה מקומית – בלי פנייה לגוגל
    page.on('request', (r) => { if (r.url().includes('/rpc/track')) g.tracked.push(r.url()); }); // ספירת כניסה נוסתה?
    page.on('console', (m) => { if (m.type() === 'error') g.consoleErrors.push(m.text()); });   // שגיאות בקונסול
    page.on('pageerror', (e) => g.consoleErrors.push(`pageerror: ${e.message}`));               // שגיאות JS שלא נתפסו
    page.on('requestfailed', (r) => g.failed.push(`${r.failure()?.errorText} ${r.method()} ${r.url()}`)); // בקשה שנכשלה ברשת
    page.on('response', (res) => { if (res.status() >= 400) g.failed.push(`${res.status()} ${res.url()}`); }); // תשובת שגיאה מהשרת
    await use(g);                                                                          // מריצים את הבדיקה
  }, { auto: true }],                                                                      // אוטומטי – גם בבדיקות שלא מבקשות אותו
});

export async function anon<T = Record<string, unknown>>(request: APIRequestContext, path: string): Promise<T[]> { // קריאה ישירה למסד כמו "קהל" (קריאה בלבד)
  const res = await request.get(`${REST}/${path}`, { headers: { apikey: SUPABASE_KEY } }); // GET בלבד, עם המפתח הציבורי
  expect(res.status(), `anon GET ${path}`).toBe(200);                                      // חייב להצליח
  return (await res.json()) as T[];                                                        // מחזירים את השורות
}

export interface CornerRow { id: string; parent_id: string | null; title: string; sort: number; icon: string | null } // פינה כפי שהקהל רואה
export interface ItemRow { id: string; title: string; kind: string; corner_id: string; expires_at: string | null; drive_file_id: string | null; storage_path: string | null; thumb_path: string | null; body: string | null } // פריט כפי שהקהל רואה

export const getCornersAnon = (r: APIRequestContext) =>                                    // כל הפינות הגלויות לקהל
  anon<CornerRow>(r, 'corners?select=id,parent_id,title,sort,icon&order=sort');            // באותו סדר כמו באפליקציה
export const getPublishedAnon = (r: APIRequestContext) =>                                  // כל הפריטים שהקהל רשאי לראות
  anon<ItemRow>(r, 'items?select=id,title,kind,corner_id,expires_at,drive_file_id,storage_path,thumb_path,body&status=eq.published'); // ההרשאות במסד מסננות את השאר

export async function openApp(page: Page, hashPath = '/') {                               // פתיחת האפליקציה במסך מסוים
  await page.goto(`./#${hashPath}`);                                                       // למשל ./#/publish
}

export async function waitHomeReady(page: Page) {                                          // מחכה שהבית יציג פינות
  await expect(page.locator('nav[aria-label="פינות"] a').first()).toBeVisible();           // לפחות פינה אחת מוצגת
}

export function hrefIds(hrefs: (string | null)[], prefix: string): string[] {             // מוציא מזהים מקישורים (#/i/<id>)
  return hrefs.map((h) => (h ?? '').split(prefix)[1] ?? '').filter(Boolean);               // רק מה שאחרי הקידומת
}

export const TINY_PNG = Buffer.from(                                                       // תמונה זעירה (1×1) לבדיקת שדה תמונה
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'); // PNG תקין

export async function pickCorner(page: Page, label: string | RegExp, path: string[]) { // בוחרים פינה באריחים: שם אחרי שם (תיקייה → פנימה). '.' בסוף = התיקייה עצמה
  const box = page.getByRole('group', { name: label });                    // הבוחר עם הכותרת הזו
  if (await box.getByRole('button', { name: 'להחליף' }).isVisible()) await box.getByRole('button', { name: 'להחליף' }).click(); // כבר יש בחירה → פותחים
  while (await box.getByRole('button', { name: '→ חזרה' }).isVisible()) await box.getByRole('button', { name: '→ חזרה' }).click(); // נפתח בתיקייה של הבחירה → עולים לרמה הראשונה
  for (const [i, name] of path.entries()) {                                // שם אחרי שם
    if (name === '.') { await box.getByRole('button', { name: `לבחור את "${path[i - 1]}" עצמה` }).click(); continue; } // הפינה עצמה
    await box.getByRole('button', { name, exact: true }).click();          // האריח
  }
}
