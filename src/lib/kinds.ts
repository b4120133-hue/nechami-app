// לאיזו קטגוריה שייך סרטון, לפי השם. משמש את התיקיות בספרייה ואת "עוד לא בקהילה" בתוך פינה.
import type { Item } from './types';                              // תיאור פריט
import { dayOf } from './months';                                 // התאריך שבשם

const KINDS: [string, string, RegExp][] = [                       // קטגוריה, אייקון, ואיך מזהים. הראשונה שמתאימה קובעת
  ['בוקר טוב', '🌅', /^בוקר טוב/], ['לילה טוב', '🌙', /^(לילה|ערב) טוב/], ['שבת שלום', '🕯️', /^שבת שלום/], // ברכות
  ['חנוכה', '🕎', /חנוכ|סביבון|כד שמן/], ['ט״ו בשבט', '🌳', /ט["״']?ו בשבט/], ['פורים', '🎭', /פורים|משלוח מנות/], ['פסח', '🍷', /פסח|ליל הסדר/], // חגים
  ['שבועות', '🌾', /חג (ה)?שבועות|לשבועות/], ['חגי תשרי', '🍎', /ראש השנה|כיפור|סוכות|סוכה|שמחת תורה/],
  ['יצירה', '🎨', /^יצירה/],
];
export const OTHER = 'תוכן', OLD = 'כפולים ישנים';                  // כל השאר, וגרסאות ישנות של סרטון שכבר יש
const DATED = / – \d{2}\.\d{2}\.20\d{2}$/;                          // שם בסגנון הישן: "… – 15.12.2026"
export const isOld = (i: Item, all: Item[]) => {                  // יש כבר אותו סרטון, מאותו יום, בשם המסודר?
  if (!DATED.test(i.title)) return false;
  const core = i.title.replace(DATED, ''), day = dayOf(i.title);
  return all.some((x) => x.id !== i.id && !DATED.test(x.title) && x.title.includes(core) && dayOf(x.title) === day);
};
export const kindOf = (i: Item, all: Item[]) => isOld(i, all) ? OLD : KINDS.find(([, , r]) => r.test(i.title))?.[0] ?? OTHER; // הקטגוריה של סרטון
export const kindsIn = (l: Item[]) => {                            // רק קטגוריות שיש בהן משהו, עם כמות
  const of = l.map((i) => kindOf(i, l));
  return [...KINDS, [OTHER, '📂'], [OLD, '🗂️']].map(([name, icon]) => ({ name: name as string, icon: icon as string, n: of.filter((k) => k === name).length })).filter((k) => k.n);
};
