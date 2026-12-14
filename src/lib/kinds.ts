// לאיזו קטגוריה שייך סרטון, לפי תחילת השם. משמש את התיקיות בספרייה ואת "עוד לא בקהילה" בתוך פינה.
import type { Item } from './types';                              // תיאור פריט

export const KINDS: [string, string][] = [['בוקר טוב', '🌅'], ['לילה טוב', '🌙'], ['שבת שלום', '🕯️'], ['יצירה', '🎨']]; // קטגוריה ואייקון
export const OTHER = 'שאר';                                       // כל מה שלא מתחיל באחת מהן
export const kindOf = (i: Item) => KINDS.find(([k]) => i.title.startsWith(k))?.[0] ?? OTHER; // הקטגוריה של סרטון
export const kindsIn = (l: Item[]) => [...KINDS, [OTHER, '📂'] as [string, string]]  // רק קטגוריות שיש בהן משהו, עם כמות
  .map(([name, icon]) => ({ name, icon, n: l.filter((i) => kindOf(i) === name).length })).filter((k) => k.n);
