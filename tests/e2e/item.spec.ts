// בדיקות מסך פריט: נגן הסרטון / התמונה מוצגים מהכתובת הנכונה, התמונות הממוזערות באמת נטענות,
// השיתוף (תפריט השיתוף של הטלפון או וואטסאפ במחשב) שולח את הכותרת והקישור הנכון, ופריט שלא קיים מציג הודעה.
import { test, expect, getPublishedAnon, openApp, waitHomeReady } from './fixtures'; // כלים משותפים
import { SUPABASE_KEY, SUPABASE_URL } from '../../src/config';                // כתובת ומפתח ציבורי

const ZERO = '00000000-0000-0000-0000-000000000000';                           // מזהה שלא קיים

test.describe('מסך פריט', () => {
  test('סרטון מהאחסון שלנו: נגן רגיל עם קישור חתום, וצפייה לא נספרת מ-localhost', async ({ page, request, guard }) => {
    const video = (await getPublishedAnon(request)).find((p) => p.kind === 'video' && p.storage_path); // סרטון שכבר באחסון
    test.skip(!video, 'אין סרטון מפורסם באחסון');                              // אם אין – מדלגים
    await page.route(/\/storage\/v1\/object\/sign\/media\/.+\?token=/, (r) => r.fulfill({ contentType: 'video/mp4', body: '' })); // לא מורידים את הסרטון עצמו בבדיקה
    await openApp(page, `/i/${video!.id}`);                                    // מסך הפריט
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(video!.title); // הכותרת
    const player = page.locator('video.viewer');                               // הנגן של הדפדפן
    await expect(player).toBeVisible();                                        // מוצג
    await expect(player).toHaveAttribute('src', /\/storage\/v1\/object\/sign\/media\/.+\?token=/); // קישור חתום מהדלי הפרטי
    await expect(player).toHaveAttribute('aria-label', video!.title);          // שם נגיש לנגן
    await expect(page.locator('iframe.viewer')).toHaveCount(0);                // בלי הנגן של דרייב
    await page.waitForLoadState('networkidle');                                // הכול נטען
    expect(guard.tracked, 'צפייה לא נספרת מ-localhost').toEqual([]);            // track(id) לא רץ
    expect(guard.blocked).toEqual([]);                                         // שום כתיבה
  });

  test('סרטון ישן מהדרייב: נגן הדרייב מוצג', async ({ page, request }) => {
    const video = (await getPublishedAnon(request)).find((p) => p.kind === 'video' && p.drive_file_id && !p.storage_path); // סרטון שעוד לא הועבר
    test.skip(!video, 'כל הסרטונים המפורסמים כבר באחסון');                      // אם אין – מדלגים
    await page.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>player</p>' })); // נגן מדומה
    await openApp(page, `/i/${video!.id}`);                                    // מסך הפריט
    const frame = page.locator('iframe.viewer');                               // הנגן
    await expect(frame).toHaveAttribute('src', `https://drive.google.com/file/d/${video!.drive_file_id}/preview`); // הכתובת הנכונה
    await expect(frame).toHaveAttribute('title', video!.title);                // כותרת נגישה לנגן
  });

  test('קובץ של פריט שלא פורסם: הקהל לא מקבל קישור חתום', async ({ request }) => {
    const res = await request.post(`${SUPABASE_URL}/storage/v1/object/sign/media/no-such/file.mp4`, { // נתיב שלא שייך לפריט מפורסם
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }, data: { expiresIn: 60 } });
    expect(res.status()).toBe(400);                                            // אין הרשאה – אין קישור
  });

  test('תמונה: מוצגת בגודל מלא מהכתובת הנכונה', async ({ page, request }) => {
    const img = (await getPublishedAnon(request)).find((p) => p.kind === 'image' && (p.drive_file_id || p.thumb_path)); // פריט תמונה
    test.skip(!img, 'אין תמונה מפורסמת');                                      // אם אין – מדלגים
    await openApp(page, `/i/${img!.id}`);                                      // מסך הפריט
    const el = page.getByRole('img', { name: img!.title });                    // התמונה לפי הכותרת שלה
    await expect(el).toBeVisible();                                            // מוצגת
    if (!img!.thumb_path) await expect(el).toHaveAttribute('src', new RegExp(`^https://lh3\.googleusercontent\.com/d/${img!.drive_file_id}=w1600(-rw)?$`)); // הגודל המלא (WebP)
    await expect.poll(() => el.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), { timeout: 20_000 }).toBe(true); // התמונה צוירה (בבדיקה: תמונה מקומית במקום גוגל)
  });

  test('תמונות ממוזערות בבית מצביעות לכתובת תקינה ועונות', async ({ page, request }) => {
    await openApp(page);                                                       // הבית
    await waitHomeReady(page);                                                 // טעון
    const thumbs = page.locator('.strip a.card .thumb:not(.text) img');        // התמונות בכרטיסים
    await expect(thumbs.first()).toBeAttached();                               // יש לפחות אחת
    const urls = await thumbs.evaluateAll((els) => els.map((e) => (e as HTMLImageElement).getAttribute('src') ?? '')); // הכתובות
    for (const u of urls.slice(0, 3)) {                                        // שלוש ראשונות (לא להעמיס)
      expect(u).toMatch(/^https:\/\/(lh3\.googleusercontent\.com\/d\/[\w-]+=w480(-rw)?|.+\/storage\/v1\/object\/public\/thumbs\/.+)$/); // דרייב או האחסון שלנו
      const res = await request.get(u);                                        // מורידים
      expect(res.status(), u).toBe(200);                                       // עונה
      expect(res.headers()['content-type'], u).toMatch(/^image\//);            // וזו תמונה
    }
  });

  test('שיתוף: תפריט השיתוף של הטלפון מקבל כותרת וקישור', async ({ page, request }) => {
    const item = (await getPublishedAnon(request))[0];                         // פריט כלשהו
    await page.addInitScript(() => {                                           // לפני שהאפליקציה עולה:
      Object.defineProperty(navigator, 'share', {                              // מחליפים את תפריט השיתוף
        configurable: true,
        value: (d: ShareData) => { (window as unknown as { __shared: ShareData }).__shared = d; return Promise.resolve(); }, // שומרים מה נשלח
      });
    });
    await page.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '' })); // נגן מדומה
    await openApp(page, `/i/${item.id}`);                                      // מסך הפריט
    await page.getByRole('button', { name: /לשתף לחברה/ }).click();            // שיתוף
    const shared = await page.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared); // מה נשלח
    expect(shared).toEqual({ title: item.title, url: page.url() });            // כותרת + הקישור לפריט
    expect(page.url()).toMatch(new RegExp(`/nechami-app/#/i/${item.id}$`));    // קישור עמוק לפריט
  });

  test('שיתוף במחשב: נפתח וואטסאפ עם הטקסט והקישור, והקישור פותח את אותו פריט', async ({ page, request, context }) => {
    const item = (await getPublishedAnon(request))[0];                         // פריט כלשהו
    await page.addInitScript(() => {                                           // לפני שהאפליקציה עולה:
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); // אין תפריט שיתוף (כמו במחשב)
      window.open = ((url: string, target: string) => { (window as unknown as { __opened: string[] }).__opened = [url, target]; return null; }) as typeof window.open; // תופסים את window.open
    });
    await page.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '' })); // נגן מדומה
    await openApp(page, `/i/${item.id}`);                                      // מסך הפריט
    await page.getByRole('button', { name: /לשתף לחברה/ }).click();            // שיתוף
    const [url, target] = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened); // מה נפתח
    const link = page.url();                                                   // הקישור לפריט
    expect(url).toBe(`https://wa.me/?text=${encodeURIComponent(`${item.title} ${link}`)}`); // הפורמט של וואטסאפ
    expect(target).toBe('_blank');                                             // בלשונית חדשה
    const text = new URL(url).searchParams.get('text')!;                       // הטקסט אחרי פענוח
    expect(text.endsWith(link)).toBe(true);                                    // נגמר בקישור (כדי שוואטסאפ יזהה אותו)

    const other = await context.newPage();                                     // מי שקיבלה את הקישור
    await other.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '' })); // נגן מדומה
    await other.goto(link);                                                    // פותחת אותו
    await expect(other.getByRole('heading', { level: 1 })).toHaveText(item.title); // רואה את אותו פריט
  });

  test('פריט שלא קיים מציג "לא נמצא"', async ({ page }) => {
    await openApp(page, `/i/${ZERO}`);                                         // מזהה ריק
    await expect(page.getByText('הפריט לא נמצא או שהוסר')).toBeVisible();     // הודעה ברורה
  });
});
