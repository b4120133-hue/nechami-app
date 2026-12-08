// בדיקות "מותר להוריד": בברירת המחדל הקהל צופה בסרטון באפליקציה בלי אפשרות הורדה; כשנחמי מתירה – מופיע "לשמור בטלפון".
// פריט אמיתי שמפורסם, אבל התשובה מהמסד משתנה בדפדפן (allow_download) – שום דבר לא נכתב במסד. הסרטון עצמו לא מורד (תשובה מדומה).
import { test, expect, getPublishedAnon, openApp } from './fixtures';         // כלים משותפים
import type { Page } from '@playwright/test';                                 // תיאור דף

async function openVideo(page: Page, allow: boolean, video: { id: string }) {  // פותח סרטון, עם היתר הורדה לפי הבדיקה
  await page.route(/\/rest\/v1\/items\?/, async (r) => {                       // הקריאה של הפריט
    const res = await r.fetch();                                               // התשובה האמיתית
    const body = await res.json() as Record<string, unknown>[];                // הרשימה
    await r.fulfill({ response: res, json: body.map((it) => ({ ...it, allow_download: allow })) }); // רק השדה הזה משתנה
  });
  await page.route(/\/storage\/v1\/object\/sign\/media\/.+\?token=/, (r) =>    // הקובץ עצמו – לא מורידים באמת
    r.fulfill({ contentType: 'video/mp4', headers: { 'Content-Length': '4' }, body: 'test' }));
  await openApp(page, `/i/${video.id}`);                                       // מסך הפריט
  await expect(page.locator('video.viewer')).toBeVisible();                    // הנגן מוצג
}

test.describe('הורדת סרטונים', () => {
  test('ברירת מחדל: אין הורדה – בלי "הורדה" בנגן, בלי לחיצה ימנית/ארוכה, ובלי כפתור שמירה', async ({ page, request }) => {
    const video = (await getPublishedAnon(request)).find((p) => p.kind === 'video' && p.storage_path); // סרטון שבאחסון
    test.skip(!video, 'אין סרטון מפורסם באחסון');
    await openVideo(page, false, video!);
    const player = page.locator('video.viewer');
    await expect(player).toHaveAttribute('controlslist', 'nodownload');        // בלי "הורדה" בתפריט של הנגן
    await expect(player).toHaveAttribute('disablepictureinpicture', '');       // בלי חלון צף
    const blocked = await player.evaluate((v) => !v.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))); // לחיצה ימנית / ארוכה
    expect(blocked, 'תפריט "שמירה בשם" חסום').toBe(true);
    await expect(page.getByRole('button', { name: /לשמור בטלפון/ })).toHaveCount(0); // אין כפתור שמירה
    await expect(page.getByRole('button', { name: /לשתף לחברה/ })).toBeVisible(); // שיתוף קישור – נשאר (מביא אנשים לאפליקציה)
  });

  test('נחמי התירה: הנגן רגיל, ו"לשמור בטלפון" מוריד ומכין שמירה', async ({ page, request }) => {
    const video = (await getPublishedAnon(request)).find((p) => p.kind === 'video' && p.storage_path);
    test.skip(!video, 'אין סרטון מפורסם באחסון');
    await openVideo(page, true, video!);
    await expect(page.locator('video.viewer')).not.toHaveAttribute('controlslist', /nodownload/); // הנגן הרגיל
    await page.getByRole('button', { name: /לשמור בטלפון/ }).click();          // לחיצה 1: מורידים
    await expect(page.getByRole('button', { name: /לשמור עכשיו/ })).toBeVisible(); // לחיצה 2 מוכנה (שיתוף / הורדה)
    await expect(page.getByRole('alert')).toHaveCount(0);                      // בלי שגיאה
  });
});
