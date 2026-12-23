// תזכורת ליודי: כשהוא נכנס והגיבוי האחרון ישן משבוע (או שעוד לא היה) – חלון קטן "צריך לגבות", עם כפתור אחד.
import { useEffect, useState } from 'react';                     // כלים של React
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';                           // מי מחובר
import { lastBackup } from '../lib/backup';                      // מתי היה הגיבוי האחרון

const LATER = 'nm2:backup-later';                                 // "אחר כך" – עד מחר
const DAYS = 7;                                                   // כל כמה ימים לגבות
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });

export default function BackupNudge() {
  const { role, name } = useAuth(), nav = useNavigate(), loc = useLocation();
  const [last, setLast] = useState<string | null | undefined>(undefined); // undefined = לא בדקנו / לא צריך
  const mine = role === 'admin' && /יודי/.test(name ?? '');        // רק ליודי – הגיבוי הולך לדרייב שלו
  useEffect(() => {
    if (!mine) return;
    try { if (localStorage.getItem(LATER) === today()) return; } catch { /* בלי זיכרון – שואלים */ }
    lastBackup().then((at) => { if (!at || Date.now() - Date.parse(at) > DAYS * 864e5) setLast(at); }, () => {});
  }, [mine]);
  if (last === undefined || loc.pathname === '/admin/backup') return null;
  const later = () => { try { localStorage.setItem(LATER, today()); } catch { /* לא נשמר */ } setLast(undefined); };
  const ago = last ? Math.floor((Date.now() - Date.parse(last)) / 864e5) : null;
  return (
    <div className="sheet-bg">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="nudge-title">
        <div className="sheet-head"><b id="nudge-title">צריך לגבות</b><button className="icon-btn" onClick={later} aria-label="אחר כך">אחר כך</button></div>
        <p>{ago === null ? 'עוד לא היה גיבוי של האפליקציה.' : `הגיבוי האחרון היה לפני ${ago} ימים.`} לחיצה אחת, ואישור בחלון של גוגל – וכל הסרטונים והנתונים נשמרים בדרייב שלך.</p>
        <button className="btn wide" onClick={() => { setLast(undefined); nav('/admin/backup'); }}>לגבות עכשיו</button>
        <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={later}>אחר כך (אזכיר מחר)</button>
      </div>
    </div>
  );
}
