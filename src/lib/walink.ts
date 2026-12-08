// קישור וואטסאפ לסטטוס: הופך מספר / קישור צ'אט לקישור בטוח, ובונה קישור-מעקב שעובר דרך האפליקציה (כדי לספור לחיצות).
const WA_HOSTS = /^(wa\.me|(api|chat)\.whatsapp\.com)$/;                   // רק כתובות וואטסאפ אמיתיות

export function toWhatsapp(input: string): string | null {                // מהקלט → קישור וואטסאפ תקין (או null)
  const v = input.trim();
  if (!v) return null;
  if (/^(https?:)?\/\//i.test(v) || v.includes('whatsapp.com') || v.startsWith('wa.me')) { // נראה כמו קישור
    try {
      const u = new URL(v.startsWith('http') ? v : 'https://' + v);        // משלימים https אם חסר
      if (u.protocol === 'https:' && WA_HOSTS.test(u.hostname)) return u.toString(); // רק וואטסאפ, רק https
    } catch { /* לא כתובת תקינה */ }
    return null;                                                           // קישור שאינו וואטסאפ – לא נתמך
  }
  const digits = v.replace(/[^\d]/g, '');                                  // מספר טלפון: רק ספרות
  if (digits.length < 7) return null;                                      // קצר מדי – לא מספר
  const intl = v.trim().startsWith('+') || digits.startsWith('972') ? digits // כבר בינלאומי
    : digits.replace(/^0/, '972');                                         // 05... ישראלי → 9725...
  return `https://wa.me/${intl}`;                                          // הקישור הרשמי
}

export function statusLink(waUrl: string, itemId?: string): string {       // קישור-מעקב להדבקה בסטטוס
  const base = location.origin + location.pathname;                        // אותה אפליקציה (אמיתית / בדיקה)
  const q = new URLSearchParams({ to: waUrl, ...(itemId ? { i: itemId } : {}) }); // יעד + איזה פרסום (לספירה)
  return `${base}#/go?${q}`;                                               // עובר דרך #/go, סופר, ומעביר
}

export function safeTarget(to: string | null): string | null {             // בצד המקבל: מוודאים שוב שהיעד בטוח
  if (!to) return null;
  try { const u = new URL(to); return u.protocol === 'https:' && WA_HOSTS.test(u.hostname) ? u.toString() : null; }
  catch { return null; }
}
