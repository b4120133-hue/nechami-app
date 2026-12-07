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
  drive_file_id: string | null;     // קובץ בדרייב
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
}

export interface AdRequest {        // בקשת פרסום מהקהל
  id?: string;                      // מזהה (נוצר לבד)
  name: string;                     // שם
  phone: string;                    // טלפון
  business?: string | null;         // עסק
  message?: string | null;          // הודעה
}

type Table<Row, Insert = Partial<Row>> = { Row: Row; Insert: Insert; Update: Partial<Row>; Relationships: [] }; // תבנית לטבלה

export interface Database {         // המבנה ש-Supabase מצפה לו
  public: {
    Tables: {
      corners: Table<Corner>;       // פינות
      items: Table<Item>;           // פריטים
      ad_requests: Table<AdRequest, AdRequest>; // בקשות פרסום
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
