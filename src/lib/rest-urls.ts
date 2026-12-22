// כתובות הקריאה של הקהל מהמסד. קובץ "נקי" (בלי window/DOM) כי גם vite.config.ts מייבא ממנו את כתובות מסך הבית,
// כדי ש-index.html יתחיל אותן עוד לפני שהקוד נטען – ושתהיה רק הגדרה אחת לכתובות.
import { SUPABASE_KEY, SUPABASE_URL } from '../config.ts';      // כתובת ומפתח ציבורי (עם סיומת – כך גם vite.config יכול לייבא)

export const ITEM_FIELDS = 'id,corner_id,advertiser_id,title,kind,body,url,drive_file_id,storage_path,mime,size_bytes,duration_s,thumb_path,status,source,created_by,published_at,created_at,updated_at,expires_at,published_to,allow_download,coupon_code,coupon_store,coupon_deal,pinned,off_new'; // רק השדות שצריך (בלי אינדקס החיפוש)

export function restUrl(table: string, q: Record<string, string>): string { // בונה כתובת קריאה מהמסד
  return `${SUPABASE_URL}/rest/v1/${table}?${new URLSearchParams({ ...q, apikey: SUPABASE_KEY })}`; // המפתח בסוף
}

export const NEW_LIMIT = 40;                                     // כמה חדשים מביאים למסך "חדש" (ולנקודות על הפינות בבית)
export const HOME_URLS = {                                       // שתי הקריאות של מסך הבית – כתובת קבועה, אז אפשר להתחיל אותן עוד לפני שהקוד נטען
  corners: restUrl('corners', { select: '*', order: 'sort.asc' }),                                   // כל הפינות
  fresh: restUrl('items', { select: ITEM_FIELDS, status: 'eq.published', off_new: 'is.false', order: 'published_at.desc', limit: String(NEW_LIMIT) }), // החדשים
};
