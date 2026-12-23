// הפינות במסך הבית, מחולקות לפי נושא. פינה חדשה שלא רשומה כאן – נכנסת לבד לקבוצה "עוד".
import type { Corner } from './types';

const GROUPS: [string, string[]][] = [                                     // כותרת הקבוצה, והפינות שבה לפי הסדר
  ['לראות וליהנות', ['נחמית', 'מתכונים', 'טיפים לבית', 'טיפים של נחמי', 'טיפים למטבח', 'השראה של נחמי', 'סרטוני חיזוק', 'חידות']], // יחד עם "חדש"; הטיפים בשם הישן או החדש, ולידם טיפי המטבח וההשראה
  ['קונים וחוסכים', ['קופונים', 'מכירות יד 2', 'מסירות יד 2']],
  ['עוזרים זה לזה', ['מטבח החסד', 'השבת אבידה', 'שידוכים']],
  ['עבודה ופרסום', ['מחפשים עובדים ועבודה', 'פרסומים והמלצות', 'הגרלות']],
];

export function groupCorners(top: Corner[]): { name: string; list: Corner[] }[] {
  const known = new Set(GROUPS.flatMap(([, t]) => t));
  const out = GROUPS.map(([name, titles]) => ({ name, list: titles.flatMap((t) => top.filter((c) => c.title === t)) }));
  out.push({ name: 'עוד', list: top.filter((c) => !known.has(c.title)) }); // מה שנוסף מאז
  return out.filter((g, i) => i === 0 || g.list.length);                   // הראשונה תמיד (יש בה "חדש"), אחרות רק אם לא ריקות
}
