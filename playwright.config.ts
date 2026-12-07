// הגדרות בדיקות הקצה-לקצה (Playwright): בונה את האפליקציה, מריץ אותה מקומית בפורט 5311,
// ובודק אותה פעמיים – כטלפון (390×844) וכמחשב. הבדיקות קוראות מהמסד האמיתי אבל לא כותבות אליו (ראו tests/e2e/fixtures.ts).
// הרצה: npm run test:e2e
import { defineConfig, devices } from '@playwright/test';      // הכלים של Playwright

const PORT = 5311;                                             // הפורט היחיד שמותר לבדיקות האלה
const BASE = `http://localhost:${PORT}/nechami-app/`;          // אותה כתובת בסיס כמו ב-GitHub Pages

export default defineConfig({
  testDir: 'tests/e2e',                                        // איפה הבדיקות
  outputDir: 'test-results',                                   // צילומים/עקבות של כישלונות (לא נכנס ל-git)
  fullyParallel: false,                                        // בדיקות באותו קובץ – אחת אחרי השנייה
  workers: 3,                                                  // מעט במקביל – לא להעמיס על המסד האמיתי
  retries: 0,                                                  // בלי ניסיונות חוזרים: כישלון = כישלון
  timeout: 60_000,                                             // זמן מרבי לבדיקה אחת
  expect: { timeout: 10_000 },                                 // זמן מרבי לכל בדיקת "מצופה"
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]], // רשימה במסוף + דוח HTML
  use: {
    baseURL: BASE,                                             // כל page.goto יחסי לכתובת הזו
    locale: 'he-IL',                                           // דפדפן בעברית, כמו אצל הקהל
    timezoneId: 'Asia/Jerusalem',                              // שעון ישראל (חשוב לערכת שבת)
    serviceWorkers: 'block',                                   // בלי sw.js – כדי שכל בקשה תעבור דרך השומר
    trace: 'retain-on-failure',                                // עקבות מלאים רק כשנכשל
    screenshot: 'only-on-failure',                             // צילום מסך רק כשנכשל
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } }, // טלפון (Chromium, מגע, 390×844)
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }, // מחשב
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`, // בונה ומריץ את הגרסה האמיתית
    url: BASE,                                                 // מחכה שהכתובת תענה
    reuseExistingServer: false,                                // תמיד בנייה טרייה (לא שרת של מישהו אחר)
    timeout: 180_000,                                          // בנייה + עלייה
    stdout: 'ignore',                                          // בלי רעש במסוף
    stderr: 'pipe',                                            // שגיאות כן מוצגות
  },
});
