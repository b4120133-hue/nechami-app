// כל "מייל" שהסטודיו פותח לקלוד של יודי (בקשה לנחמית, אישור, בקשת שינוי, בקשה חדשה) נשמר גם בתיבה שלנו (studio-inbox).
// הקוד של יודי לא משתנה: תופסים את הלחיצה על קישור mailto שהוא יוצר, וקוראים ממנו את הנושא והטקסט.
// תקופת מעבר: המייל ממשיך להיפתח כרגיל. כשהקלוד של יודי יקרא רק מהתיבה – משנים את MAIL_TOO ל-false (ואז נחמי לא צריכה ללחוץ "שליחה").
import { supabase } from '../lib/supabase';                                // החיבור (עם הכניסה של איש הצוות)

export const MAIL_TOO = true;                                              // גם מייל (עד שיודי מאשר שהתיבה עובדת אצלו)
const seen = new Set<string>();                                            // לא לשמור את אותה הודעה פעמיים ברצף (לחיצה כפולה)

export function parseMailto(href: string): { to: string; subject: string; body: string } | null { // mailto → נושא + טקסט
  if (!/^mailto:/i.test(href)) return null;                                // לא מייל
  const q = href.indexOf('?');                                             // הפרמטרים אחרי ?
  const to = decodeURIComponent(href.slice(7, q < 0 ? undefined : q));     // למי
  const p = new URLSearchParams(q < 0 ? '' : href.slice(q + 1).replace(/\+/g, '%2B')); // + נשאר + (base64)
  const subject = p.get('subject') ?? '', body = p.get('body') ?? '';     // נושא וטקסט
  return subject || body ? { to, subject, body } : null;                   // ריק – לא שומרים
}

export async function saveToInbox(subject: string, body: string): Promise<boolean> { // שולח לתיבה (true = נשמר)
  const key = subject + '|' + body.length;                                 // "טביעת אצבע" פשוטה
  if (seen.has(key)) return true;                                          // כבר נשמר עכשיו
  seen.add(key); setTimeout(() => seen.delete(key), 30_000);              // חצי דקה
  const { error } = await supabase.functions.invoke('studio-inbox', { body: { action: 'put', subject, body } });
  if (error) seen.delete(key);                                             // לא נשמר – אפשר לנסות שוב
  return !error;
}

export function installInbox() {                                           // מתחיל להאזין (פעם אחת)
  document.addEventListener('click', (e) => {                              // שלב "תפיסה" – לפני שהדפדפן פותח את המייל
    const a = (e.target as Element | null)?.closest?.('a[href^="mailto:"]') as HTMLAnchorElement | null;
    if (!a) return;                                                        // לא קישור מייל
    const m = parseMailto(a.getAttribute('href') ?? '');
    if (!m || !/NECHAMI/.test(m.body + m.subject)) return;                 // רק ההודעות לקלוד (יש בהן NECHAMIT-… / NECHAMI-…)
    if (!MAIL_TOO) e.preventDefault();                                     // אחרי המעבר: בלי מייל בכלל
    saveToInbox(m.subject, m.body).catch(() => {});                        // ברקע; אם נכשל – המייל עדיין יוצא (בתקופת המעבר)
  }, true);
}
