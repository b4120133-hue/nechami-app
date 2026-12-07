// מסך פריט: נגן לסרטון / תמונה / טקסט, וכפתור שיתוף בוואטסאפ.
import { useParams } from 'react-router-dom';                   // מזהה הפריט מהכתובת
import { TopBar } from '../components/TopBar';                  // הפס העליון
import { useCached } from '../lib/cache';                       // טעינה מהירה
import { getItem, track } from '../lib/api';                    // קריאה למסד + ספירת צפייה
import { useEffect } from 'react';                              // פעולה כשהמסך נפתח
import { playerUrl, thumbUrl } from '../lib/media';             // כתובות נגן ותמונה

export default function ItemPage() {
  const { id = '' } = useParams();                              // מזהה הפריט
  const { data: item, loading } = useCached(`i:${id}`, () => getItem(id)); // הפריט (מיידי אם כבר נצפה)
  useEffect(() => { if (id) track(id); }, [id]);                // סופרים צפייה (פעם אחת לביקור)

  if (!item) {                                                  // עוד לא נטען / לא קיים
    return (<><TopBar title="" /><p className="note">{loading ? 'טוען…' : 'הפריט לא נמצא או שהוסר'}</p></>);
  }

  const shareUrl = location.href;                               // הכתובת של המסך הזה
  const share = async () => {                                   // שיתוף
    if (navigator.share) {                                      // בטלפון: תפריט השיתוף של המכשיר
      try { await navigator.share({ title: item.title, url: shareUrl }); } catch { /* ביטלו – בסדר */ }
    } else {                                                    // במחשב: וואטסאפ ווב
      open(`https://wa.me/?text=${encodeURIComponent(item.title + ' ' + shareUrl)}`, '_blank');
    }
  };

  const player = playerUrl(item);                               // נגן מהדרייב
  const img = thumbUrl(item);                                   // תמונה

  return (
    <>
      <TopBar title={item.title} />                             {/* כותרת הפריט */}
      <main className="page" style={{ paddingTop: 14 }}>
        {(item.kind === 'video' || item.kind === 'file') && player && ( // סרטון או קובץ (PDF) – בתצוגה של דרייב
          <iframe className="viewer" src={player} title={item.title} allow="autoplay; fullscreen" allowFullScreen loading="lazy" /> // נגן הסרטון
        )}
        {item.kind === 'image' && img && <img src={img.replace('w480', 'w1600')} alt={item.title} style={{ borderRadius: 18 }} />} {/* תמונה בגודל מלא */}
        {item.body && <div className="body-text" style={{ marginTop: 14 }}>{item.body}</div>} {/* טקסט / מתכון */}
        {item.kind === 'link' && item.url && (
          <a className="btn wide" style={{ marginTop: 14 }} href={item.url} target="_blank" rel="noopener">לפתיחת הקישור</a> // קישור חיצוני
        )}
        <button className="btn ghost wide" style={{ marginTop: 16 }} onClick={share}>💬 לשתף לחברה</button> {/* שיתוף */}
      </main>
    </>
  );
}
