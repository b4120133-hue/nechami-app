// בדיקות "פרסום בקהילה" והטפסים לקהל. הטפסים לעולם לא נשלחים למסד האמיתי:
// בודקים את הכללים, השדות, הודעות "חסר" ואת חישובי המחיר – עד לפני השליחה הסופית.
// (וגם אם משהו בכל זאת ינסה לשלוח – השומר ב-fixtures.ts חוסם כל כתיבה בדפדפן עצמו.)
import { test, expect, openApp, TINY_PNG } from './fixtures';                  // כלים משותפים
import { FORMS, GROUPS, type Field, type RequestKind } from '../../src/lib/forms'; // מבנה הטפסים (מקור האמת)
import type { Page } from '@playwright/test';                                  // תיאור דף
const asApp = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); // כאילו נפתח מהאפליקציה המותקנת

const submit = (page: Page) => page.getByRole('button', { name: 'שליחה' });   // כפתור השליחה
const alertBox = (page: Page) => page.getByRole('alert');                       // הודעת השגיאה

async function fillField(page: Page, f: Field) {                               // ממלא שדה אחד לפי הסוג שלו
  switch (f.type) {
    case 'text': case 'tel': case 'textarea':                                  // טקסט
      await page.getByLabel(f.label).fill('בדיקה אוטומטית'); return;            // ממלאים
    case 'number':                                                             // מספר
      await page.getByLabel(f.label).fill('3'); return;                        // ממלאים
    case 'choice':                                                             // בחירה אחת
      await page.getByRole('group', { name: f.label }).getByRole('button').first().click(); return; // האפשרות הראשונה
    case 'photo':                                                              // תמונה
      await page.locator('label.field.photo input[type=file]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: TINY_PNG }); // מצרפים
      await expect(page.getByRole('img', { name: 'התמונה שנבחרה' })).toBeVisible(); return; // מוצגת תצוגה מקדימה
    default: return;                                                           // מונה/בחירות – לא חובה
  }
}

test.describe('מסך "פרסום בקהילה"', () => {
  test('מציג את כל הטפסים בשלוש קבוצות', async ({ page }) => {
    await openApp(page, '/publish');                                           // המסך
    for (const g of GROUPS) await expect(page.getByRole('heading', { name: g.title, level: 2 })).toBeVisible(); // כל קבוצה
    const all = GROUPS.flatMap((g) => g.items);                                // כל הטפסים
    expect(all.map((i) => i.kind).sort()).toEqual(Object.keys(FORMS).filter((k) => k !== 'prayer_names').sort()); // כל סוג טופס מופיע בדיוק פעם אחת (שמות לתפילה – בבית, לא כאן)
    await expect(page.locator('a.choice')).toHaveCount(all.length);           // אותה כמות כפתורים
    for (const it of all) await expect(page.getByRole('link', { name: new RegExp(it.label) })).toHaveAttribute('href', `#/publish/${it.kind}`); // כל כפתור לטופס שלו
    await expect(page.getByRole('link', { name: '050-4120123' })).toHaveAttribute('href', 'tel:0504120123'); // טלפון לדחוף
  });

  test('כתובות ישנות / לא מוכרות חוזרות למסך הטפסים', async ({ page }) => {
    await openApp(page, '/advertise');                                         // הכתובת הישנה
    await expect(page).toHaveURL(/#\/publish$/);                               // הועברנו
    await openApp(page, '/publish/no_such_form');                              // טופס שלא קיים
    await expect(page).toHaveURL(/#\/publish$/);                               // חזרה לרשימה
  });

  test('כניסה לטופס מהרשימה', async ({ page }) => {
    await openApp(page, '/publish');                                           // הרשימה
    await page.getByRole('link', { name: /שידוכים/ }).click();                 // לטופס
    await expect(page).toHaveURL(/#\/publish\/shidduch$/);                     // הכתובת
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(FORMS.shidduch.title); // הכותרת
  });
});

test.describe('טפסים: שדות חובה (בלי שליחה)', () => {
  for (const kind of Object.keys(FORMS) as RequestKind[]) {                    // לכל טופס
    const def = FORMS[kind];                                                   // ההגדרה שלו
    test(`${def.title}`, async ({ page, guard }) => {
      if (def.appOnly) await asApp(page);                                      // טופס שרק באפליקציה – פותחים "מהאפליקציה"
      await openApp(page, `/publish/${kind}`);                                 // פותחים
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(def.title); // כותרת
      await expect(page.locator('ul.rules li')).toHaveCount(def.rules?.length ?? 0); // כל הכללים מוצגים
      await expect(page.getByLabel(def.nameLabel ?? 'שם', { exact: true })).toHaveCount(def.anon ? 0 : 1); // שדה שם (בטופס אנונימי – אין)
      await expect(page.getByLabel('טלפון', { exact: true })).toHaveCount(def.anon ? 0 : 1); // שדה טלפון (בטופס אנונימי – אין)
      const trap = page.locator('input[name=website]');                        // מלכודת הרובוטים
      await expect(trap).toHaveAttribute('aria-hidden', 'true');               // מוסתרת מקוראי מסך
      await expect(trap).toHaveAttribute('tabindex', '-1');                    // לא מגיעים אליה במקלדת
      await expect(trap).toHaveCSS('opacity', '0');                            // שקופה לגמרי
      await expect(trap).toHaveCSS('position', 'absolute');                    // מחוץ לזרימת הדף – לא תופסת מקום

      const required = def.fields.filter((f) => 'required' in f && f.required); // שדות החובה בטופס
      for (const f of required) {                                              // אחד אחד, לפי הסדר:
        await submit(page).click();                                            // מנסים לשלוח (הבדיקה בקוד עוצרת לפני רשת)
        await expect(alertBox(page)).toHaveText(`חסר: ${f.label}`);            // מסבירים מה חסר
        if (f.type === 'textarea' || f.type === 'text') {                      // טקסט: רווחים בלבד לא נחשבים
          await page.getByLabel(f.label).fill('   ');                          // רק רווחים
          await submit(page).click();                                          // שוב
          await expect(alertBox(page)).toHaveText(`חסר: ${f.label}`);          // עדיין חסר
        }
        await fillField(page, f);                                              // ממלאים אותו
      }
      // אחרי שדה החובה האחרון לא לוחצים "שליחה" – זה כבר היה נשלח למסד האמיתי
      expect(guard.blocked, 'אף טופס לא ניסה לשלוח').toEqual([]);              // שום ניסיון כתיבה
    });
  }
});

test.describe('טפסים: שדות מיוחדים', () => {
  test('קובץ שאינו תמונה נדחה, ותמונה מוצגת', async ({ page }) => {
    await openApp(page, '/publish/lost');                                      // טופס עם תמונה
    const input = page.locator('label.field.photo input[type=file]');          // שדה התמונה
    await expect(input).toHaveAttribute('accept', 'image/*');                  // רק תמונות
    await input.setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); // קובץ טקסט
    await expect(alertBox(page)).toHaveText('אפשר לצרף רק תמונה');             // נדחה
    await input.setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: TINY_PNG }); // תמונה
    await expect(page.getByRole('img', { name: 'התמונה שנבחרה' })).toBeVisible(); // מוצגת
    await expect(alertBox(page)).toHaveCount(0);                               // השגיאה נעלמה
  });

  test('בחירה אחת ובחירות מרובות מסמנות aria-pressed', async ({ page }) => {
    await openApp(page, '/publish/volunteer');                                 // טופס התנדבות
    const days = page.getByRole('group', { name: 'באיזה ימים אפשר?' });        // ימים
    const sun = days.getByRole('button', { name: 'ראשון' });                   // ראשון
    const mon = days.getByRole('button', { name: 'שני' });                     // שני
    await sun.click(); await mon.click();                                      // בוחרים שניים
    await expect(sun).toHaveAttribute('aria-pressed', 'true');                 // מסומן
    await expect(mon).toHaveAttribute('aria-pressed', 'true');                 // מסומן
    await sun.click();                                                         // מבטלים אחד
    await expect(sun).toHaveAttribute('aria-pressed', 'false');                // לא מסומן
    await expect(mon).toHaveAttribute('aria-pressed', 'true');                 // השני נשאר

    await openApp(page, '/publish/shidduch');                                  // טופס שידוכים
    const forWho = page.getByRole('group', { name: 'המודעה עבור' });           // בחירה אחת
    await forWho.getByRole('button', { name: 'בחור', exact: true }).click();   // בחור
    await forWho.getByRole('button', { name: 'בחורה', exact: true }).click();  // מחליפים לבחורה
    await expect(forWho.getByRole('button', { name: 'בחור', exact: true })).toHaveAttribute('aria-pressed', 'false'); // רק אחת
    await expect(forWho.getByRole('button', { name: 'בחורה', exact: true })).toHaveAttribute('aria-pressed', 'true'); // נבחרה
  });

  test('ערכת שבת: מוצגת השבת הנכונה (לפי רביעי 17:00 בשעון ישראל)', async ({ page }) => {
    await openApp(page, '/publish/shabbat_kit');                               // הטופס
    const txt = await page.locator('p.pill').textContent();                    // "הבקשה תיכנס לשבת D.M"
    const m = txt!.match(/(\d{1,2})\.(\d{1,2})/)!;                             // יום וחודש
    const il = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' })); // עכשיו בישראל
    const dow = il.getDay();                                                   // יום בשבוע (0=ראשון)
    const thisSat = new Date(il); thisSat.setDate(il.getDate() + (6 - dow));   // שבת של השבוע הזה (או היום, אם שבת)
    const thisWed = new Date(il); thisWed.setDate(il.getDate() + (3 - dow)); thisWed.setHours(17, 0, 0, 0); // רביעי 17:00 של השבוע הזה
    const expected = new Date(thisSat);                                        // אם עוד לא עבר המועד – השבת הזו
    if (il > thisWed) expected.setDate(thisSat.getDate() + 7);                 // עבר – השבת שאחריה
    expect(`${Number(m[1])}.${Number(m[2])}`).toBe(`${expected.getDate()}.${expected.getMonth() + 1}`); // אותו תאריך
  });
});

test.describe('טפסים: חישובי מחיר', () => {
  test('פרסום לעסקים: חודשים × ₪5,000 + צילום + סיקור', async ({ page }) => {
    await openApp(page, '/publish/business_ad');                               // הטופס
    const price = page.locator('.price');                                      // סיכום המחיר
    const total = price.locator('.total');                                     // שורת הסה"כ
    await expect(total).toContainText('₪5,000');                               // ברירת מחדל: חודש אחד
    await page.getByRole('group', { name: /לכמה חודשים/ }).getByRole('button', { name: '3 חודשים' }).click(); // 3 חודשים
    await expect(price).toContainText('חבילת בסיס × 3');                       // שורת הבסיס
    await expect(total).toContainText('₪15,000');                              // 3 × 5,000

    const shoot = page.locator('.counter').filter({ hasText: 'צילום סושיאל' }); // מונה צילום
    const cover = page.locator('.counter').filter({ hasText: 'הגעה לסיקור' });  // מונה סיקור
    await shoot.getByRole('button', { name: 'פחות' }).click();                 // מינוס מאפס
    await expect(shoot.locator('.stepper span')).toHaveText('0');              // לא יורד מתחת ל-0
    await shoot.getByRole('button', { name: 'עוד' }).click();                  // +1
    await shoot.getByRole('button', { name: 'עוד' }).click();                  // +1
    await cover.getByRole('button', { name: 'עוד' }).click();                  // +1
    await expect(price).toContainText('צילום סושיאל × 2');                     // שורה
    await expect(price).toContainText('₪3,000');                               // 2 × 1,500
    await expect(price).toContainText('הגעה לסיקור × 1');                      // שורה
    await expect(price).toContainText('₪800');                                 // 1 × 800
    await expect(total).toContainText('₪18,800');                              // 15,000 + 3,000 + 800
    await cover.getByRole('button', { name: 'פחות' }).click();                 // מורידים סיקור
    await expect(price).not.toContainText('הגעה לסיקור');                      // השורה נעלמה
    await expect(total).toContainText('₪18,000');                              // 15,000 + 3,000

    for (let i = 0; i < 25; i++) await shoot.getByRole('button', { name: 'עוד' }).click(); // הרבה פעמים
    await expect(shoot.locator('.stepper span')).toHaveText('20');             // תקרה של 20
  });

  test('יד 2 מעל ₪5,000: מחיר + מע"מ 18%', async ({ page }) => {
    await openApp(page, '/publish/yad2_paid');                                 // הטופס
    const price = page.locator('.price');                                      // סיכום
    const total = price.locator('.total');                                     // סה"כ
    await expect(total).toContainText('₪413');                                 // ברירת מחדל: עם גרפיקה 350 + 63
    const g = page.getByRole('group', { name: 'איך תרצו לפרסם?' });           // הבחירה
    await g.getByRole('button', { name: /ללא גרפיקה/ }).click();               // בלי גרפיקה
    await expect(price).toContainText('₪200');                                 // מחיר
    await expect(price).toContainText('₪36');                                  // מע"מ 18%
    await expect(total).toContainText('₪236');                                 // סה"כ
    await g.getByRole('button', { name: /כולל גרפיקה/ }).click();              // עם גרפיקה
    await expect(price).toContainText('₪350');                                 // מחיר
    await expect(price).toContainText('₪63');                                  // מע"מ
    await expect(total).toContainText('₪413');                                 // סה"כ
  });

  test('טפסים חינמיים בלי סיכום מחיר', async ({ page }) => {
    await asApp(page);                                                         // גם הטפסים שרק באפליקציה
    for (const kind of Object.keys(FORMS) as RequestKind[]) {                  // כל הטפסים
      if (FORMS[kind].price) continue;                                         // רק החינמיים
      await openApp(page, `/publish/${kind}`);                                 // פותחים
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(FORMS[kind].title); // נטען
      await expect(page.locator('.price')).toHaveCount(0);                     // אין מחיר
    }
  });
});

test.describe('שמות לתפילה: רק מתוך האפליקציה, אנונימי', () => {
  test('מהדפדפן: אין טופס, יש הסבר איך להוריד', async ({ page }) => {
    await openApp(page, '/publish/prayer_names');                              // דפדפן רגיל
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('שמות לתפילה'); // הכותרת
    await expect(page.getByText(/רק מתוך האפליקציה/)).toBeVisible();          // ההסבר
    await expect(page.getByLabel('השמות והבקשה')).toHaveCount(0);              // אין טופס
  });
  test('מהאפליקציה: שדה חופשי אחד, בלי שם וטלפון', async ({ page }) => {
    await asApp(page);                                                         // כאילו מהאפליקציה
    await openApp(page, '/publish/prayer_names');
    await expect(page.getByLabel('השמות והבקשה')).toBeVisible();               // שדה אחד חופשי
    await expect(page.getByLabel('טלפון', { exact: true })).toHaveCount(0);    // בלי טלפון
    await expect(page.getByRole('button', { name: 'רפואה שלמה' })).toHaveCount(0); // בלי בחירת ישועה
  });
});

test.describe('טפסים: שם וטלפון', () => {
  // היה באג (תוקן בלילה 8.12): שם וטלפון לא נבדקו בדפדפן, והתמונה עלתה לאחסון לפני שהמסד דחה את הבקשה (קובץ יתום).
  // עכשיו הטופס בודק שם וטלפון לפי אותם כללים של המסד, לפני כל פנייה לשרת. השומר מוודא שלא יצאה שום בקשה.
  test('שם וטלפון ריקים נעצרים בדפדפן, בלי פנייה לשרת', async ({ page, guard }) => {
    await openApp(page, '/publish/yad2_free');                                 // טופס עם תמונה
    for (const f of FORMS.yad2_free.fields) await fillField(page, f);          // ממלאים את כל שדות החובה
    await submit(page).click();                                                // שליחה בלי שם וטלפון (השומר חוסם כל כתיבה)
    await expect(alertBox(page)).toBeVisible();                                // מופיעה הודעה
    expect(guard.blocked, 'לא אמור להיות ניסיון העלאה/שליחה').toEqual([]);    // הדפדפן היה צריך לעצור לפני הרשת
  });
});

test('שמות לתפילה: חלון קופץ בכניסה + כרטיס בולט בבית, ולא בתוך "פרסום"', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nm2:prayer-pop', '1'));   // כאילו נסגר לפני הרבה זמן → מגיע להציג
  await page.goto('#/');
  const pop = page.getByRole('dialog', { name: 'שמות לתפילה' });                  // החלון
  await expect(pop).toContainText('קברי צדיקים');
  await pop.getByRole('button', { name: 'לא עכשיו' }).click();
  await expect(pop).toHaveCount(0);                                              // נסגר
  await page.getByRole('link', { name: /שמות לתפילה/ }).first().click();        // הכרטיס בבית
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('שמות לתפילה');
  await page.goto('#/publish');                                                  // מסך הפרסום
  await expect(page.getByRole('link', { name: /שמות לתפילה/ })).toHaveCount(0);  // כבר לא שם
});
