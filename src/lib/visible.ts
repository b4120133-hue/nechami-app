// מה הקהל רואה – במקום אחד. משמש גם את הקהל וגם את מצב "לראות כמו הקהל" של הצוות.
// הצוות מקבל מהמסד גם פינות מוסתרות (חגים, חומרי מקור…) – כאן מסננים אותן כשמסתכלים כמו הקהל.
import { useCallback, useMemo } from 'react';                              // כלים של React
import { useAuth } from './auth';                                          // מי מחובר, ומצב "כמו הקהל"
import { useCached } from './cache';                                       // הפינות מהזיכרון
import { getCorners } from './api';                                        // הפינות מהמסד
import type { Corner, Item } from './types';                               // תיאורי הנתונים

export function publicCorners(all: Corner[]): Corner[] {                    // רק פינות גלויות, שגם כל הפינות מעליהן גלויות
  const byId = new Map(all.map((c) => [c.id, c]));                         // פינה לפי מזהה
  const ok = (c: Corner | undefined, depth: number): boolean => {          // הפינה וכל מה שמעליה גלויים?
    if (!c || c.is_public === false || depth > 20) return false;           // מוסתרת / אב חסר / לולאה – לא
    return !c.parent_id || ok(byId.get(c.parent_id), depth + 1);           // ראשית – כן; אחרת בודקים את האב
  };
  return all.filter((c) => ok(c, 0));                                      // מה שנשאר
}

export function isLive(it: Item): boolean {                                // פריט שהקהל יכול לראות: מפורסם ובתוקף
  if (it.status && it.status !== 'published') return false;                // טיוטה / ממתין / הוסר – לא
  return !it.expires_at || Date.parse(it.expires_at) > Date.now();         // בלי תאריך סיום, או שעוד לא עבר
}

export function usePublicView(): boolean {                                  // מסתכלים כמו הקהל? (קהל אמיתי או צוות במצב "כמו הקהל")
  const { role, asPublic } = useAuth();                                    // תפקיד ומתג
  return !role || asPublic;                                                // לא צוות, או שהמתג דלוק
}

export function useCorners() {                                              // הפינות שמותר להציג עכשיו (במקום useCached('corners') במסכי הקהל)
  const res = useCached('corners', getCorners);                            // כל מה שהמסד החזיר
  const pub = usePublicView();                                             // כמו הקהל?
  const data = useMemo(() => (res.data && pub ? publicCorners(res.data) : res.data), [res.data, pub]); // קהל – מסננים; צוות – הכול
  return { ...res, data, all: res.data };                                  // אותה צורה כמו useCached (+ all: כל מה שהגיע, לזיהוי פינה מוסתרת)
}

export function useItemFilter() {                                           // מסנן פריטים לצוות במצב "כמו הקהל"
  const { role, asPublic } = useAuth();                                    // רק כשצוות מסתכל כמו הקהל (לקהל המסד כבר מסנן)
  const corners = useCorners();                                            // הפינות הגלויות
  const on = !!role && asPublic;                                           // להפעיל?
  const shown = useMemo(() => (corners.data ? new Set(corners.data.map((c) => c.id)) : null), [corners.data]); // מזהי הפינות הגלויות
  return useCallback((items: Item[]): Item[] => {                          // מקבל רשימה ומחזיר רק מה שהקהל רואה
    if (!on) return items;                                                 // צוות רגיל / קהל – בלי שינוי
    return items.filter((it) => isLive(it) && (!shown || !it.corner_id || shown.has(it.corner_id))); // מפורסם, בתוקף, ובפינה גלויה
  }, [on, shown]);
}
