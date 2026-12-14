// קופון: השם נבנה לבד מהחנות וההנחה, והרשימה מסודרת כך שמה שנגמר קודם – ראשון.
import type { Item } from './types';

export const couponTitle = (store: string, deal: string) => [store.trim(), deal.trim()].filter(Boolean).join(' – '); // "חנות – 10% הנחה"

export function activeCoupons(list: Item[]): Item[] {
  const end = (i: Item) => (i.expires_at ? Date.parse(i.expires_at) : Infinity);  // בלי תאריך = בסוף
  return list.filter((i) => end(i) > Date.now())                                  // גם רשימה ישנה מזיכרון הטלפון לא תציג קופון שנגמר
    .sort((a, b) => (end(a) === end(b) ? 0 : end(a) - end(b)));
}
