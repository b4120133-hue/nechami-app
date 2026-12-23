// "🎬 סרטון היום": בכל יום סרטון אחר מהסרטונים של הקהילה. כולן רואות אותו סרטון באותו יום (לפי התאריך בישראל).
import { Link } from 'react-router-dom';                                  // מעבר למסך הסרטון
import { useCached } from '../lib/cache';                                 // טעינה עם זיכרון
import { getVideos } from '../lib/api';                                   // הסרטונים מהמסד
import { thumbUrl } from '../lib/media';                                  // התמונה הממוזערת
import type { Item } from '../lib/types';                                 // תיאור פריט
import { useItemFilter } from '../lib/visible';                           // "כמו הקהל": בלי פריטים מפינות מוסתרות

export function dayNumber(now = new Date()): number {                     // מספר היום לפי שעון ישראל (מתחלף בחצות)
  const d = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // "2026-12-08"
  return Math.floor(Date.parse(d) / 864e5);                               // ימים מאז 1970
}

export function pickOfDay(videos: Item[], day = dayNumber()): Item | null { // הסרטון של היום
  const list = videos.filter((v) => thumbUrl(v));                         // רק עם תמונה (כרטיס יפה)
  if (!list.length) return null;                                          // אין סרטונים – לא מציגים
  const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));      // סדר קבוע (לא תלוי במה שעלה היום)
  return sorted[day % sorted.length];                                     // כל יום – הבא בתור
}

export function VideoOfDay() {
  const videos = useCached('videos', () => getVideos());                  // הסרטונים (מהזיכרון מיד)
  const shown = useItemFilter();                                          // מסנן "כמו הקהל"
  const v = pickOfDay(shown(videos.data ?? []));                          // הסרטון של היום (רק ממה שהקהל רואה)
  if (!v) return null;                                                    // אין – לא תופס מקום
  return (
    <section>
      <h2 className="section-title">סרטון היום</h2>
      <Link to={`/i/${v.id}`} className="hero" aria-label={`סרטון היום: ${v.title}`}> {/* לחיצה → הסרטון */}
        <div className="hero-thumb">
          <img src={thumbUrl(v)!} alt="" decoding="async" crossOrigin="anonymous" referrerPolicy="no-referrer" /> {/* כמו בכרטיס רגיל */}
          <span className="play" aria-hidden />                    {/* סימן נגן */}
        </div>
        <div className="hero-title">{v.title}</div>                       {/* שם הסרטון */}
      </Link>
    </section>
  );
}
