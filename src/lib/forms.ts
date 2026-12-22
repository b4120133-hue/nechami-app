// כל הטפסים לקהל, מוגדרים כאן כרשימה (לא כקוד). להוסיף/לשנות טופס = לשנות כאן בלבד.
// התוכן, הכללים והמחירים הועתקו מהאפליקציה הקיימת של יודי, מילה במילה.

export type RequestKind =                                                   // אותם סוגים כמו במסד
  'business_ad' | 'yad2_paid' | 'yad2_free' | 'shidduch' | 'lost' | 'found' | 'shabbat_kit' | 'volunteer' | 'prayer_names';

export type Values = Record<string, string | number | string[] | undefined>; // מה שהוקלד בטופס

export type Field =                                                         // סוגי שדות:
  | { type: 'text' | 'tel' | 'textarea'; key: string; label: string; placeholder?: string; required?: boolean; hint?: string } // טקסט
  | { type: 'number'; key: string; label: string; placeholder?: string; required?: boolean; min?: number; max?: number }     // מספר
  | { type: 'choice'; key: string; label: string; required?: boolean; options: { value: string; label: string; hint?: string }[] } // בחירה אחת
  | { type: 'multi'; key: string; label: string; options: string[] }       // כמה בחירות
  | { type: 'counter'; key: string; label: string; hint?: string; price: number } // כמות (−/+) עם מחיר
  | { type: 'photo'; key: 'photo'; label: string; required?: boolean; hint?: string }; // תמונה אחת

export interface FormDef {
  kind: RequestKind;                                                        // איזה טופס
  title: string;                                                            // כותרת
  rules?: string[];                                                         // כללים שמוצגים למעלה
  fields: Field[];                                                          // השדות (חוץ משם וטלפון)
  nameLabel?: string;                                                       // איך קוראים לשדה "שם"
  price?: (v: Values) => { lines: [string, number][]; total: number };      // חישוב מחיר (אם בתשלום)
  done?: string;                                                            // מה כתוב אחרי השליחה
  appOnly?: boolean;                                                        // רק מתוך האפליקציה המותקנת (כדי שישמרו אותה)
}

const n = (v: unknown) => Number(v) || 0;                                   // הופך ערך למספר (ריק = 0)
const VAT = 0.18;                                                           // מע"מ

export const FORMS: Record<RequestKind, FormDef> = {
  business_ad: {
    kind: 'business_ad', title: 'פרסום לעסקים', nameLabel: 'שם העסק / איש קשר',
    rules: ['חבילת בסיס: חשיפה מלאה מול אלפי חברי הקהילה של נחמי, בכל הערוצים, לאורך כל החודש',
      '4 פרסומים בסטטוס של נחמי', 'פרסומים בקבוצות של הקהילה', 'העלאה לאפליקציה של הקהילה של נחמי',
      'ליווי אישי בניסוח ועיצוב הפרסום'],
    fields: [
      { type: 'choice', key: 'months', label: 'לכמה חודשים? (₪5,000 לחודש)', required: true,
        options: [{ value: '1', label: 'חודש' }, { value: '2', label: '2 חודשים' }, { value: '3', label: '3 חודשים' }] },
      { type: 'counter', key: 'photo_shoot', label: 'צילום סושיאל', hint: 'צילום מקצועי לרשתות', price: 1500 },
      { type: 'counter', key: 'coverage', label: 'הגעה לסיקור', hint: 'נחמי מגיעה לסקר את האירוע / העסק', price: 800 },
      { type: 'textarea', key: 'extras', label: 'תוספות שונות', placeholder: 'למשל: פרסום בחג, הגרלה לחברי הקהילה...' },
    ],
    price: (v) => {                                                         // חודשים × 5,000 + תוספות
      const lines: [string, number][] = [[`חבילת בסיס × ${n(v.months) || 1}`, 5000 * (n(v.months) || 1)]];
      if (n(v.photo_shoot)) lines.push([`צילום סושיאל × ${n(v.photo_shoot)}`, 1500 * n(v.photo_shoot)]);
      if (n(v.coverage)) lines.push([`הגעה לסיקור × ${n(v.coverage)}`, 800 * n(v.coverage)]);
      return { lines, total: lines.reduce((t, [, p]) => t + p, 0) };
    },
  },
  yad2_paid: {
    kind: 'yad2_paid', title: 'יד 2 · מעל ₪5,000',
    rules: ['כל המוצרים מופיעים בתמונה אחת', 'כיתוב על התמונה עם מספר טלפון', 'תמונות על דוגמניות לא יעלו', 'מוצרים שנראים לא איכותיים לא יעלו'],
    fields: [
      { type: 'choice', key: 'graphics', label: 'איך תרצו לפרסם?', required: true, options: [
        { value: 'with', label: 'כולל גרפיקה – ₪350', hint: 'אנחנו מעצבים את הפרסום' },
        { value: 'without', label: 'ללא גרפיקה – ₪200', hint: 'יש לי תמונה מוכנה' }] },
      { type: 'photo', key: 'photo', label: 'תמונת המוצר', required: true, hint: 'תמונה אחת בלבד' },
      { type: 'textarea', key: 'text', label: 'מה לכתוב בגרפיקה?', required: true, placeholder: 'למשל: שעון יוקרה, כמו חדש, ₪8,000, טלפון 05X-XXXXXXX' },
    ],
    price: (v) => {                                                         // מחיר + מע"מ
      const base = v.graphics === 'without' ? 200 : 350;
      return { lines: [['מחיר הפרסום', base], ['מע״מ 18%', Math.round(base * VAT)]], total: Math.round(base * (1 + VAT)) };
    },
  },
  yad2_free: {
    kind: 'yad2_free', title: 'יד 2 · עד ₪5,000 (חינם)',
    rules: ['כל המוצרים מופיעים בתמונה אחת', 'כיתוב על התמונה עם מספר טלפון', 'תמונות על דוגמניות לא יעלו', 'מוצרים שנראים לא איכותיים לא יעלו'],
    fields: [
      { type: 'photo', key: 'photo', label: 'תמונת המוצר', required: true, hint: 'תמונה אחת בלבד' },
      { type: 'textarea', key: 'text', label: 'פרטי המוצר', required: true, placeholder: 'מה המוצר, מצב ומחיר. למשל: עגלת תינוק, במצב מצוין, ₪900' },
    ],
  },
  shidduch: {
    kind: 'shidduch', title: 'מודעת שידוכים',
    rules: ['יש להעלות תמונה עם כיתוב מדויק: פרטי המודעה ולמי לפנות לצורך השידוך', 'לא יעלו תמונות של בחורות',
      'העלאה רק ממקור ראשון: קרבה ראשונה לבחור או לבחורה'],
    fields: [
      { type: 'choice', key: 'for', label: 'המודעה עבור', required: true, options: [{ value: 'בחור', label: 'בחור' }, { value: 'בחורה', label: 'בחורה' }] },
      { type: 'choice', key: 'relation', label: 'מה הקרבה שלך למועמד/ת?', required: true,
        options: ['הורים', 'אחים', 'גיסים', 'אחר'].map((x) => ({ value: x, label: x })) },
      { type: 'text', key: 'relation_other', label: 'אם בחרת "אחר" – מה הקרבה?', placeholder: 'כתבו מה הקרבה' },
      { type: 'photo', key: 'photo', label: 'תמונת המודעה', required: true, hint: 'עם הכיתוב ופרטי הפנייה' },
    ],
  },
  lost: {
    kind: 'lost', title: 'איבדתי משהו',
    rules: ['חשוב מאוד להעלות תמונה של המוצר. אין תמונה? לפחות של מוצר זהה או דומה – זה מושך את העין',
      'כיתוב על התמונה: מה נאבד, מתי נאבד ולמי לפנות', 'רצוי מאוד לחזור אלינו ברגע שהאבידה נמצאה, כדי שנוריד את הפרסום'],
    fields: [
      { type: 'photo', key: 'photo', label: 'תמונת המוצר', required: true, hint: 'עם כיתוב על התמונה' },
      { type: 'textarea', key: 'text', label: 'פרטים נוספים', required: true, placeholder: 'מה נאבד, מתי ואיפה' },
    ],
  },
  found: {
    kind: 'found', title: 'מצאתי משהו',
    rules: ['נא להעלות תמונה חלקית של המוצר', 'חובה להשאיר משהו לסימנים! לא לפרסם את כל הפרטים, כדי שבעל האבידה יוכל למסור סימנים ולקבל אותה',
      'כיתוב על התמונה: מה נמצא, איפה נמצא, טלפון ומתי אפשר להתקשר'],
    fields: [
      { type: 'photo', key: 'photo', label: 'תמונת המוצר (חלקית)', required: true },
      { type: 'textarea', key: 'text', label: 'פרטים נוספים', required: true, placeholder: 'מה נמצא, איפה ומתי' },
    ],
  },
  shabbat_kit: {
    kind: 'shabbat_kit', title: 'ערכה לשבת', nameLabel: 'שם משפחה',
    rules: ['המטבח מיועד למשפחות שהאמא לא מתפקדת, מכל סיבה שהיא', 'כל ערכה כוללת 4–5 מנות. האוכל הוא אוכל לשבת בלבד',
      'ניתן להגיש בקשה עד יום רביעי בשעה 17:00. בקשות שיגיעו אחרי לא יתקבלו לשבוע זה, רק לשבועות הבאים'],
    fields: [
      { type: 'number', key: 'people', label: 'כמה נפשות?', required: true, min: 1, max: 30 },
      { type: 'number', key: 'age_min', label: 'גיל האוכל הקטן', min: 0, max: 120 },
      { type: 'number', key: 'age_max', label: 'גיל האוכל הגדול', min: 0, max: 120 },
      { type: 'textarea', key: 'reason', label: 'סיבת הבקשה', required: true, hint: 'כמה מילים, הכול נשמר בדיסקרטיות' },
      { type: 'text', key: 'referred_by', label: 'על ידי מי הופניתם אלינו?' },
    ],
    done: 'הבקשה התקבלה ונשמרת בדיסקרטיות. נחזור אליכם בהקדם',
  },
  volunteer: {
    kind: 'volunteer', title: 'התנדבות למטבח החסד',
    rules: ['דרושות מתנדבות! כל שעה שלך במטבח היא שבת שלמה למשפחה שצריכה את זה'],
    fields: [
      { type: 'multi', key: 'days', label: 'באיזה ימים אפשר?', options: ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי'] },
      { type: 'multi', key: 'hours', label: 'באיזה שעות?', options: ['בוקר', 'צהריים', 'ערב'] },
      { type: 'text', key: 'hours_exact', label: 'או שעות מדויקות', placeholder: 'למשל 9:00–12:00' },
      { type: 'multi', key: 'skills', label: 'מה את יודעת לעשות?', options: ['בישול', 'אפייה', 'אריזה', 'ניקיון', 'חלוקה / נהיגה'] },
      { type: 'textarea', key: 'wish', label: 'מה היית רוצה לעשות?', hint: 'כל רעיון ורצון יתקבלו בשמחה' },
    ],
    done: 'תודה רבה! נחזור אלייך בהקדם 💛',
  },
  prayer_names: {                                                           // שמות לתפילה (כללי: קברי צדיקים, מקומות קדושים, עת רצון)
    kind: 'prayer_names', title: 'שמות לתפילה', nameLabel: 'השם שלך', appOnly: true,
    rules: ['נחמי תתפלל על השמות במקומות קדושים ובקברי צדיקים', 'כל שם בשורה נפרדת: שם ושם האם. למשל: שרה בת רחל',
      'לעילוי נשמה: שם ושם האב', 'השמות נשמרים בדיסקרטיות ולא מתפרסמים'],
    fields: [
      { type: 'choice', key: 'purpose', label: 'לאיזו ישועה?', required: true,
        options: ['רפואה שלמה', 'זיווג הגון', 'זרע של קיימא', 'פרנסה טובה', 'ישועה והצלחה', 'עילוי נשמה'].map((x) => ({ value: x, label: x })) },
      { type: 'textarea', key: 'names', label: 'השמות לתפילה', required: true, placeholder: 'שרה בת רחל\nמשה בן לאה', hint: 'כל שם בשורה נפרדת' },
    ],
    done: 'השמות התקבלו 🙏 נחמי תזכיר אותם בתפילה',
  },
};

export const GROUPS: { title: string; items: { kind: RequestKind; label: string; hint: string }[] }[] = [ // מסך "פרסום בקהילה"
  { title: 'פרסום לעסקים', items: [{ kind: 'business_ad', label: 'חבילות פרסום', hint: 'סטטוס, קבוצות ואפליקציה' }] },
  { title: 'יד 2', items: [
    { kind: 'yad2_free', label: 'מוצרים עד ₪5,000', hint: 'פרסום חינם' },
    { kind: 'yad2_paid', label: 'מוצרים מעל ₪5,000', hint: 'בתשלום, עם או בלי גרפיקה' }] },
  { title: 'חסד', items: [
    { kind: 'shidduch', label: 'שידוכים', hint: 'מודעה לבחור או לבחורה' },
    { kind: 'lost', label: 'איבדתי משהו', hint: 'השבת אבידה' },
    { kind: 'found', label: 'מצאתי משהו', hint: 'השבת אבידה' },
    { kind: 'shabbat_kit', label: 'ערכה לשבת', hint: 'מטבח החסד' },
    { kind: 'volunteer', label: 'התנדבות', hint: 'למטבח החסד' }] },
  { title: 'תפילה', items: [{ kind: 'prayer_names', label: 'שמות לתפילה', hint: 'נחמי תתפלל על השמות במקומות קדושים' }] },
];

export const KIND_LABEL: Record<RequestKind, string> =                       // שם קצר לכל סוג (לתיבת הבקשות)
  Object.fromEntries(Object.values(FORMS).map((f) => [f.kind, f.title])) as Record<RequestKind, string>;

export function shabbatFor(now = new Date()): Date {                        // לאיזו שבת תיכנס ערכה שמבקשים עכשיו (כמו במסד)
  const il = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' })); // השעה בישראל
  const cut = new Date(il); cut.setHours(17, 0, 0, 0);                      // 17:00...
  cut.setDate(cut.getDate() + ((3 - il.getDay() + 7) % 7));                 // ...ביום רביעי הקרוב
  const sat = new Date(cut); sat.setDate(cut.getDate() + 3);                // השבת שאחריו
  if (il > cut) sat.setDate(sat.getDate() + 7);                             // אחרי המועד → שבוע הבא
  return sat;
}

export const ILS = (x: number) => '₪' + x.toLocaleString('he-IL');          // מחיר בשקלים: ₪5,000
