// בדיקות נתונים מול המסד האמיתי – קריאה בלבד, כמו "קהל" (המפתח הציבורי):
// פריטים שתאריך הסיום שלהם עבר, טיוטות ופריטים שמחכים לאישור לא חוזרים לקהל,
// טבלאות פרטיות (בקשות, צוות, לקוחות) לא נקראות, ומה שמוצג באפליקציה זהה בדיוק למה שהמסד מתיר.
import { test, expect, anon, getCornersAnon, getPublishedAnon, hrefIds, openApp, REST } from './fixtures'; // כלים משותפים
import { SUPABASE_KEY } from '../../src/config';                               // המפתח הציבורי

test.describe('פריטים שפג תוקפם ופרטיות', () => {
  test('המסד לא מחזיר לקהל פריטים שפג תוקפם או שלא פורסמו', async ({ request }) => {
    const now = new Date().toISOString();                                      // עכשיו
    const expired = await anon(request, `items?select=id&expires_at=lt.${encodeURIComponent(now)}`); // פג תוקף
    expect(expired, 'אין פריטים שפג תוקפם לקהל').toEqual([]);                  // ההרשאות מסננות
    const unpublished = await anon(request, 'items?select=id,status&status=neq.published'); // כל מה שלא פורסם
    expect(unpublished, 'אין טיוטות/ממתינים לקהל').toEqual([]);                // ההרשאות מסננות
    for (const p of await getPublishedAnon(request)) {                         // כל מה שכן חוזר
      if (p.expires_at) expect(Date.parse(p.expires_at), `${p.id} פג תוקף`).toBeGreaterThan(Date.now()); // בתוקף
    }
  });

  test('טבלאות פרטיות לא נקראות על ידי הקהל', async ({ request }) => {
    for (const table of ['requests', 'staff', 'crm_docs', 'daily_stats']) {    // טבלאות שרק הצוות קורא
      const res = await request.get(`${REST}/${table}?select=*&limit=1`, { headers: { apikey: SUPABASE_KEY } }); // ניסיון קריאה (GET)
      const rows = res.ok() ? ((await res.json()) as unknown[]) : [];          // שגיאת הרשאה = אין שורות
      expect(rows, `${table} חשופה לקהל`).toEqual([]);                         // שום שורה
    }
  });

  test('האפליקציה מציגה בדיוק את הפריטים שהמסד מתיר (כל הפינות)', async ({ page, request }) => {
    test.setTimeout(120_000);                                                  // עוברים על כל הפינות
    const corners = await getCornersAnon(request);                             // כל הפינות
    const published = await getPublishedAnon(request);                         // כל הפריטים המותרים
    const seen = new Set<string>();                                            // מה ראינו באפליקציה
    for (const c of corners) {                                                 // כל פינה (גם פינות-משנה)
      await openApp(page, `/c/${c.id}`);                                       // פותחים
      await expect(page.getByRole('heading').filter({ hasText: c.title }).first()).toBeVisible(); // נטענה (במפרסמים השם בכותרת הגדולה)
      const expectedHere = published.filter((p) => p.corner_id === c.id).length; // כמה צפויים כאן (רק של הפינה עצמה)
      const hasSubs = corners.some((x) => x.parent_id === c.id) || c.title === 'נחמית'; // יש בה תיקיות → אין הודעת 'ריק'
      const cards = page.locator('.grid a.card, a.coupon-title');                              // הכרטיסים
      if (expectedHere === 0) {                                                // פינה ריקה:
        if (hasSubs) { await expect(page.getByRole('navigation', { name: /^(פינות-משנה|המפרסמים)$/ })).toBeVisible(); await expect(cards).toHaveCount(0); continue; } // רק התיקיות
        await expect(/הגרל/.test(c.title) ? page.getByRole('region', { name: 'ההגרלה' }) : page.getByText('עוד אין כאן תכנים. בקרוב')).toBeVisible(); // הודעת "ריק" (בהגרלות: הכניסה להגרלה)
        continue;                                                              // לפינה הבאה
      }
      const more = page.getByRole('button', { name: 'להציג עוד' });            // טעינת עוד (אם יש יותר מ-24)
      while (await more.isVisible()) { await more.click(); await expect(more).not.toHaveText('טוען…'); } // טוענים הכול
      await expect(cards).toHaveCount(expectedHere);                           // כל הפריטים של הפינה
      hrefIds(await cards.evaluateAll((els) => els.map((e) => e.getAttribute('href'))), '#/i/').forEach((id) => seen.add(id)); // אוספים
    }
    expect(seen).toEqual(new Set(published.map((p) => p.id)));                 // בדיוק אותה קבוצה
  });
});
