// החיבור האמיתי ל-Supabase (הספרייה הגדולה, כ-53KB בדחיסה). נטען רק כשצריך: צוות מחובר, כניסה, שליחת טופס.
// אף קובץ לא מייבא אותו ישירות – רק דרך supabase.ts (שטוען אותו בעצלתיים).
import { createClient } from '@supabase/supabase-js'; // הספרייה הרשמית של Supabase
import { SUPABASE_KEY, SUPABASE_URL } from '../config'; // כתובת ומפתח ציבורי

export const client = createClient(SUPABASE_URL, SUPABASE_KEY, { // יוצרים חיבור אחד לכל האפליקציה
  auth: {
    persistSession: true, autoRefreshToken: true,                // זוכר התחברות של מנהלים ומחדש אותה לבד
    flowType: 'pkce',                                            // הקישור במייל חוזר עם ?code= ולא עם # – לא מתנגש בניווט של האפליקציה
    detectSessionInUrl: true,                                    // כשחוזרים מהמייל – מתחברים לבד
  },
});
