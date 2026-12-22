// תיאור הטבלאות במסד, בשביל בדיקת טעויות בקוד.
// כשהמסד יעלה – נייצר את הקובץ הזה אוטומטית ממנו (supabase gen types) והוא יחליף את הידני.

export type ItemKind = 'video' | 'image' | 'text' | 'recipe' | 'link' | 'file';                    // סוג פריט
export type ItemStatus = 'draft' | 'pending_review' | 'changes_requested' | 'published' | 'archived'; // שלב בתהליך

export interface Corner {           // פינה (מדור)
  id: string;                       // מזהה
  parent_id: string | null;         // פינה-אם (ריק = ראשית)
  title: string;                    // שם
  icon: string | null;              // אימוג'י
  keywords: string[];               // מילים לניחוש
  drive_folder_id: string | null;   // תיקייה בדרייב
  sort: number;                     // סדר
  is_public: boolean;               // גלוי לקהל?
  created_at: string;               // נוצר
}

export interface Item {             // פריט (סרטון/תמונה/מתכון...)
  id: string;                       // מזהה
  corner_id: string | null;         // פינה
  advertiser_id: string | null;     // מפרסם
  title: string;                    // כותרת
  kind: ItemKind;                   // סוג
  body: string | null;              // טקסט
  url: string | null;               // קישור
  drive_file_id: string | null;     // קובץ בדרייב (פריטים ישנים)
  storage_path: string | null;      // קובץ באחסון שלנו (דלי media) – כשיש, הוא הקובע
  mime: string | null;              // סוג קובץ
  size_bytes: number | null;        // גודל
  duration_s: number | null;        // אורך סרטון
  thumb_path: string | null;        // תמונה ממוזערת
  status: ItemStatus;               // שלב
  source: string;                   // מקור
  created_by: string | null;        // מי העלה
  published_at: string | null;      // פורסם ב-
  created_at: string;               // נוצר ב-
  updated_at: string;               // עודכן ב-
  expires_at: string | null;        // עד מתי מוצג (פרסום בתשלום); ריק = תמיד
  published_to: string[];           // לאן פורסם (קהילה/פייסבוק/אינסטגרם/סטטוס)
  publish_at?: string | null;       // מתי יעלה לבד (ריק = לא מתוזמן)
  publish_quiet?: boolean;          // עולה בלי התראה לטלפונים (ברכות יומיות)
  coupon_code?: string | null;      // קוד קופון שהקהל מעתיק
  coupon_store?: string | null;     // שם החנות
  coupon_deal?: string | null;      // מה ההנחה
  pinned?: boolean;                 // נעוץ בראש הפינה (כללים / תבנית)
  off_new?: boolean;                // לא מופיע ב"חדש" (פריט ישן שסודר לפינה)
  allow_download?: boolean;         // מותר לקהל לשמור לטלפון (ברירת מחדל: לא; נחמי קובעת)
}

export interface PublicRequest {    // בקשה מהקהל (טופס)
  id: string;                       // מזהה
  kind: string;                     // איזה טופס
  name: string;                     // שם
  phone: string;                    // טלפון
  data: Record<string, unknown>;    // שאר השדות
  photo_path: string | null;        // תמונה מצורפת
  for_shabbat: string | null;       // לערכת שבת: לאיזו שבת
  status: 'new' | 'handled' | 'spam'; // מצב טיפול
  created_at: string;               // מתי נשלח
}
