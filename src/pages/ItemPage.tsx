// מסך פריט: נגן לסרטון / תמונה / טקסט, וכפתור שיתוף בוואטסאפ.
import { useParams } from 'react-router-dom';                   // מזהה הפריט מהכתובת
import { TopBar } from '../components/TopBar';                  // הפס העליון
import { peekItem, useCached } from '../lib/cache';                       // טעינה מהירה
import { getItem, track } from '../lib/api';                    // קריאה למסד + ספירת צפייה
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';                              // פעולה כשהמסך נפתח
import { MediaView } from '../components/MediaView';           // הסרטון / התמונה / ה-PDF
import { Coupon } from '../components/Coupon';                 // קוד קופון
import { safeUrl } from '../lib/url';                          // רק כתובות אינטרנט רגילות
import { LikeButton } from '../components/LikeButton';         // ❤️ אהבתי

import { useAuth } from '../lib/auth';                          // נחמי?
import type { Item } from '../lib/types';                       // תיאור פריט
import { shownTitle } from '../lib/media';                     // השם בלי הסימון הפנימי
import { useItemFilter } from '../lib/visible';                // "כמו הקהל": פריט מוסתר – כאילו לא קיים

const ItemAdmin = lazy(() => import('../components/ItemAdmin')); // כפתורי הניהול – הקהל לא מוריד אותם

export default function ItemPage() {
  const { role, asPublic } = useAuth();                         // מנהלת רואה גם כפתורי ניהול
  const [edited, setEdited] = useState<{ id: string; patch: Partial<Item> } | null>(null); // מה שנחמי שינתה עכשיו
  const { id = '' } = useParams();                              // מזהה הפריט
  const { data, loading } = useCached(`i:${id}`, () => getItem(id)); // הפריט (מיידי אם כבר נצפה)
  const listed = useMemo(() => peekItem<Item>(id), [id]);       // או מהרשימה שממנה הגיעו
  const base = data ?? (loading ? listed : null);               // עד שמגיעה התשובה הטרייה
  const shown = useItemFilter();                                // מסנן "כמו הקהל"
  const raw = base && edited?.id === id ? { ...base, ...edited.patch } : base; // עם השינוי, אם היה
  const item = raw && shown([raw]).length ? raw : null;         // כמו הקהל: טיוטה / פג תוקף / פינה מוסתרת → "לא נמצא"
  useEffect(() => { if (id) track(id); }, [id]);                // סופרים צפייה (פעם אחת לביקור)

  if (!item) {                                                  // עוד לא נטען / לא קיים
    return (<><TopBar title="" /><p className="note">{loading ? 'טוען…' : 'הפריט לא נמצא או שהוסר'}</p></>);
  }

  const shareUrl = location.href;                               // הכתובת של המסך הזה
  const share = async () => {                                   // שיתוף
    if (navigator.share) {                                      // בטלפון: תפריט השיתוף של המכשיר
      try { await navigator.share({ title: shownTitle(item.title), url: shareUrl }); } catch { /* ביטלו – בסדר */ }
    } else {                                                    // במחשב: וואטסאפ ווב
      open(`https://wa.me/?text=${encodeURIComponent(shownTitle(item.title) + ' ' + shareUrl)}`, '_blank');
    }
  };

  return (
    <>
      <TopBar title={shownTitle(item.title)} />                             {/* כותרת הפריט */}
      <main className="page" style={{ paddingTop: 14 }}>
        <MediaView item={item} />                                 {/* הקובץ עצמו: מהאחסון שלנו, או מהדרייב לפריט ישן */}
        {item.body && <div className="body-text" style={{ marginTop: 14 }}>{item.body}</div>} {/* טקסט / מתכון */}
        {item.coupon_code && <Coupon item={item} />}
        {!item.coupon_code && safeUrl(item.url) && (
          <a className="btn wide" style={{ marginTop: 14 }} href={safeUrl(item.url)!} target="_blank" rel="noopener">לפתיחת הקישור</a> // קישור חיצוני
        )}
        <div className="pair">                                    {/* שיתוף ולב, זה ליד זה */}
          <button className="btn wide" onClick={share}>לשתף</button> {/* שיתוף */}
          <LikeButton key={id} id={id} />                         {/* לב – גם בלי התחברות */}
        </div>
        {role === 'admin' && !asPublic && <Suspense fallback={null}><ItemAdmin key={id} id={id} onChange={(p) => setEdited((e) => ({ id, patch: { ...(e?.id === id ? e.patch : {}), ...p } }))} /></Suspense>} {/* נחמי: לערוך / להוריד */}
      </main>
    </>
  );
}
