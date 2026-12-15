// קישור שמצרפים לפריט: מנקים, מוסיפים https אם חסר, ולא מקבלים שום דבר שהוא לא כתובת אינטרנט רגילה.
export function cleanUrl(s: string): string | null {               // ריק → null; לא תקין → הודעה ברורה
  const t = s.trim(); if (!t) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[\w.-]+\.[a-z]{2,}:\d/i.test(t) ? t : 'https://' + t);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || /\s/.test(t)) throw 0;
    return u.href;
  } catch { throw new Error('הקישור לא תקין. מעתיקים אותו שוב ומדביקים'); }
}
export const safeUrl = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? u : null); // לפני שמציגים כפתור לקהל
export function viaNechami(u: string, code?: string | null): string { // קישור לחנות → החנות רואה שהגיעו מהקהילה של נחמי (בכלי הסטטיסטיקה שלה)
  try {
    const x = new URL(u);
    if (/^(wa\.me|api\.whatsapp\.com|(www\.)?whatsapp\.com)$/i.test(x.hostname)) { // וואטסאפ של העסק: הודעה מוכנה שאומרת שהגיעו מנחמי
      if (!x.searchParams.has('text')) x.searchParams.set('text', `היי, הגעתי דרך נחמי ברוינר${code ? ` (קוד: ${code})` : ''}`);
      return x.href;
    }
    if (x.searchParams.has('utm_source')) return u;               // לחנות כבר יש קישור מעקב משלה – לא נוגעים
    x.searchParams.set('utm_source', 'nechami');                   // מאיפה: נחמי
    x.searchParams.set('utm_medium', 'community-app');             // דרך: האפליקציה של הקהילה
    x.searchParams.set('utm_campaign', 'coupon');                  // מה: קופון
    if (code) x.searchParams.set('utm_content', code);             // איזה קוד
    return x.href;
  } catch { return u; }                                            // כתובת מוזרה → כמו שהיא
}
