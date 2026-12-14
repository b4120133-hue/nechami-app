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
