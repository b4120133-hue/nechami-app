// קופון: השם נבנה לבד מהחנות וההנחה, והרשימה מסודרת כך שמה שנגמר קודם – ראשון.
import type { Item } from './types';
import { supabase } from './supabase';                                     // לחיפוש לוגו שמור
import { cleanUrl } from './url';                                          // קישור תקין בלבד

export const couponTitle = (store: string, deal: string) => [store.trim(), deal.trim()].filter(Boolean).join(' – '); // "חנות – 10% הנחה"

export function activeCoupons(list: Item[]): Item[] {
  const end = (i: Item) => (i.expires_at ? Date.parse(i.expires_at) : Infinity);  // בלי תאריך = בסוף
  return list.filter((i) => end(i) > Date.now())                                  // גם רשימה ישנה מזיכרון הטלפון לא תציג קופון שנגמר
    .sort((a, b) => (end(a) === end(b) ? 0 : end(a) - end(b)));
}

// קישור לעסק: אתר רגיל, או מספר וואטסאפ (מדביקים מספר → נהיה קישור לצ'אט עם העסק)
export function shopLink(s: string): string | null {                             // ריק → null; לא תקין → שגיאה מ-cleanUrl
  const d = s.trim().replace(/[\s()-]/g, '');                                     // מספר בלי רווחים ומקפים
  if (/^(\+?972|0)5\d{8}$/.test(d)) return 'https://wa.me/972' + d.replace(/^\+?972|^0/, ''); // נייד ישראלי → וואטסאפ
  return cleanUrl(s);                                                             // אחרת – קישור רגיל
}
export const isWhatsapp = (u?: string | null) => !!u && /^https?:\/\/(wa\.me|api\.whatsapp\.com|(www\.)?whatsapp\.com)\//i.test(u); // קישור לוואטסאפ?

export async function savedLogo(store: string): Promise<string | null> {          // לוגו שכבר שמור לעסק הזה (מקופון קודם)
  const s = store.trim(); if (s.length < 2) return null;                          // שם קצר מדי – לא מחפשים
  const { data } = await supabase.from('items').select('thumb_path').ilike('coupon_store', s.replace(/[%_\\]/g, '\\$&')) // אותו שם, בלי הבדל אותיות
    .not('thumb_path', 'is', null).order('updated_at', { ascending: false }).limit(1);
  return (data?.[0] as { thumb_path: string } | undefined)?.thumb_path ?? null;   // האחרון שהועלה
}
