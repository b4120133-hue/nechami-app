// הגדרות ציבוריות של המערכת. מותר שיופיעו בקוד: המפתח כאן הוא "ציבורי" (publishable),
// וההגנה האמיתית היא ההרשאות (RLS) בתוך המסד. מפתח סודי (secret) לעולם לא נכנס לכאן.
// כתובת משלנו (nechami-app.com) – בשביל טלפונים כשרים: המסנן מאשר רק אותה, אז כל הפניות עוברות דרכה (cloudflare/worker.js).
export const SUPABASE_DIRECT = 'https://iaexoqubblgancpjhbgz.supabase.co';        // כתובת המסד הישירה (פרויקט nechami-community)
export const OWN_DOMAIN = 'nechami-app.com';                                       // הכתובת שלנו
export const API_PROXY = `https://api.${OWN_DOMAIN}`;                              // המסד דרך הכתובת שלנו (Worker ב-Cloudflare)
export const onOwnDomain = (host = (globalThis as { location?: { hostname: string } }).location?.hostname ?? '') => // האם נפתחנו מהכתובת שלנו (בבנייה – אין דף, אז לא)
  host === OWN_DOMAIN || host.endsWith(`.${OWN_DOMAIN}`);                          // nechami-app.com או www.nechami-app.com
export const SUPABASE_URL = onOwnDomain() ? API_PROXY : SUPABASE_DIRECT;           // מהכתובת שלנו – דרך העוקף; מכל מקום אחר – ישר, בדיוק כמו היום
export const SUPABASE_KEY = 'sb_publishable_H3UJ04jqM5XOVe2QbNLwbQ_ksdzxBTJ';     // המפתח הציבורי

const EXTERNAL: Record<string, string> = {                                         // שירותים חיצוניים שעוברים גם הם דרך הכתובת שלנו (אותה רשימה ב-worker.js)
  'https://lh3.googleusercontent.com/': 'lh3',                                     // תמונות גיבוי מגוגל
  'https://www.hebcal.com/': 'hebcal',                                             // זמני שבת וחגים
  'https://www.sefaria.org/': 'sefaria',                                           // פרקי תהילים
};
export function ext(url: string): string {                                         // כתובת חיצונית → דרך הכתובת שלנו (רק כשנפתחנו ממנה)
  if (!onOwnDomain()) return url;                                                  // באתר הרגיל – בלי שינוי
  for (const [from, key] of Object.entries(EXTERNAL))                              // מחפשים שירות מוכר
    if (url.startsWith(from)) return `${API_PROXY}/_x/${key}/${url.slice(from.length)}`; // ‎/_x/hebcal/... וכו'
  return url;                                                                      // לא מוכר – כמו שהוא
}
