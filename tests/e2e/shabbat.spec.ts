// בדיקות "זמני שבת": פוסטר יוצא רק כשהזמנים מהמקור (Hebcal) מתאימים לשקיעה; זמן שגוי או מקור לא זמין → הודעה ברורה ובלי פוסטר.
// הכול בדפדפן: כניסת צוות מזויפת, Hebcal מדומה (תשובה שמחושבת כאן), והשעון קבוע (שבוע של 11.12.2026). שום דבר לא נכתב.
import { test, expect, REST } from './fixtures';                              // כלים משותפים
import type { Page, Route } from '@playwright/test';                           // תיאורי דף ובקשה
import { CITIES, sunsetUtcMinutes } from '../../src/lib/shabbat';             // אותה נוסחה כמו באפליקציה

const UID = '00000000-0000-4000-8000-0000000000ab';                           // משתמש שלא קיים
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp: 4102444800, role: 'authenticated' })}.x`; // טוקן מזויף
const SESSION = { access_token: JWT, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } };

const hhmm = (min: number) => { const m = Math.round(min) + 120; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }; // UTC → שעון ישראל (חורף, +2)
function hebcal(r: Route, shiftCandles = 0, chagSunday = false) {             // תשובה "כמו Hebcal" לפי המיקום שבבקשה (chagSunday: מוצ"ש הוא ערב חג)
  const u = new URL(r.request().url());
  const lat = +u.searchParams.get('latitude')!, lon = +u.searchParams.get('longitude')!, b = +u.searchParams.get('b')!; // עיר + דקות הדלקה
  const rt = u.searchParams.get('m') === '72';                                // בקשת ר"ת
  const fri = '2026-12-11', sat = '2026-12-12';
  const candles = hhmm(sunsetUtcMinutes(fri, lat, lon) - b + shiftCandles);   // הדלקה = שקיעה פחות b (ואולי "טעות" מכוונת)
  const hav = hhmm(sunsetUtcMinutes(sat, lat, lon) + (rt ? 72 : 40));         // צאת שבת
  return r.fulfill({ contentType: 'application/json', json: { items: [
    { date: `${fri}T${candles}:00+02:00`, category: 'candles', title: 'Candle lighting', hebrew: 'הדלקת נרות' },
    { date: sat, category: 'parashat', title: 'Parashat Miketz', hebrew: 'פָּרָשַׁת מִקֵּץ' },
    chagSunday ? { date: `${sat}T${hav}:00+02:00`, category: 'candles', title: 'Candle lighting', hebrew: 'הדלקת נרות' } // כמו ר"ה תשפ"ח: במוצ"ש "הדלקה" ולא "הבדלה"
      : { date: `${sat}T${hav}:00+02:00`, category: 'havdalah', title: 'Havdalah', hebrew: 'הבדלה' },
    ...(chagSunday ? [{ date: '2026-12-13', category: 'holiday', yomtov: true, title: 'Rosh Hashana II', hebrew: 'רֹאשׁ הַשָּׁנָה ב׳' }] : []),
  ] } });
}

async function open(page: Page, onHebcal: (r: Route) => unknown) {            // צוות "מחובר", שעון קבוע, Hebcal מדומה
  const ref = new URL(REST).hostname.split('.')[0];
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00+02:00'));       // יום שלישי → שבת 11–12.12
  await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.removeItem('shabbatPrefs'); }, [`sb-${ref}-auth-token`, JSON.stringify(SESSION)]);
  await page.route('**/rest/v1/**', (r) => {                                  // המסד – מדומה (רק "מי אני")
    const one = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    return r.fulfill({ contentType: 'application/json', json: r.request().url().includes('/staff') ? (one ? { role: 'editor', display_name: 'בדיקה' } : [{ role: 'editor' }]) : [] });
  });
  await page.route('https://www.hebcal.com/**', onHebcal);                    // Hebcal – מדומה
  await page.goto('#/admin/shabbat');
  await page.getByRole('button', { name: /להכין את הפוסטר/ }).click();        // "להכין"
}

test.describe('זמני שבת לסטטוס', () => {
  test('זמנים תקינים → פוסטר + טבלת בדיקה + שיתוף', async ({ page }) => {
    await open(page, (r) => hebcal(r));
    await expect(page.getByRole('img', { name: /זמני שבת/ })).toBeVisible({ timeout: 20000 }); // הפוסטר
    const jlm = CITIES.find((c) => c.name === 'ירושלים')!;
    const expected = hhmm(sunsetUtcMinutes('2026-12-11', jlm.lat, jlm.lon) - 40); // הדלקה בירושלים (40 דקות)
    await expect(page.getByRole('row', { name: /ירושלים/ })).toContainText(expected); // הזמן בטבלה
    await expect(page.getByRole('table')).toContainText('פרשת מקץ');           // בלי ניקוד
    await expect(page.getByRole('row')).toHaveCount(6);                        // כותרת + 5 ערי ברירת המחדל
    await expect(page.getByRole('button', { name: /לשתף לסטטוס/ })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('זמן שלא מתאים לשקיעה → לא יוצא פוסטר, הודעה ברורה', async ({ page }) => {
    await open(page, (r) => hebcal(r, 25));                                    // 25 דקות "טעות"
    await expect(page.getByRole('alert')).toContainText('לא מתאים לשקיעה');
    await expect(page.getByRole('img', { name: /זמני שבת/ })).toHaveCount(0);
  });

  test('חג ביום ראשון (מוצ"ש = ערב חג): צאת השבת מההדלקה של החג + הערה', async ({ page }) => {
    await open(page, (r) => hebcal(r, 0, true));
    await expect(page.getByRole('img', { name: /זמני שבת/ })).toBeVisible({ timeout: 20000 });
    const jlm = CITIES.find((c) => c.name === 'ירושלים')!;
    await expect(page.getByRole('row', { name: /ירושלים/ })).toContainText(hhmm(sunsetUtcMinutes('2026-12-12', jlm.lat, jlm.lon) + 40)); // צאת השבת
    await expect(page.getByRole('table')).toContainText('במוצאי שבת נכנס: ראש השנה ב׳'); // ההערה
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('המקור לא זמין → הודעה, ואפשר לנסות שוב', async ({ page }) => {
    await open(page, (r) => r.fulfill({ status: 503, body: '' }));
    await expect(page.getByRole('alert')).toContainText('לא זמין');
    await expect(page.getByRole('button', { name: /להכין את הפוסטר/ })).toBeEnabled(); // הכפתור חוזר
  });
});
