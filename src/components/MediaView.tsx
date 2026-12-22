// מציג את הקובץ של פריט: סרטון / תמונה / PDF.
// קובץ באחסון שלנו (storage_path) – נגן רגיל של הדפדפן עם קישור חתום. פריט ישן מהדרייב – הנגן של דרייב, כמו קודם.
import React, { useEffect, useState } from 'react';                        // כלים של React
import { playerUrl, shownTitle, thumbUrl } from '../lib/media';                        // כתובות דרייב ותמונה ממוזערת
import { mediaUrl } from '../lib/storage';                                 // קישור חתום לקובץ שלנו
import { useAuth } from '../lib/auth';                                      // מי צופה
import type { Item } from '../lib/types';                                  // תיאור פריט

export function MediaView({ item, small = false }: { item: Item; small?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);                     // הקישור החתום
  const [err, setErr] = useState<string | null>(null);                     // לא הצליח לקבל קישור
  const [tick, setTick] = useState(0);                                     // "לנסות שוב"
  const path = item.storage_path;                                          // איפה הקובץ אצלנו (אם בכלל)
  const { role, asPublic } = useAuth();
  const locked = role !== 'admin' || asPublic;                             // רק ההנהלה יכולה להוריד; לכל השאר – בלי כפתורי הורדה ושמירה
  const noSave = locked ? { onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(), draggable: false, // בלי "שמירת תמונה/סרטון בשם" בלחיצה ימנית / גרירה
    style: { WebkitTouchCallout: 'none', userSelect: 'none' } as React.CSSProperties } : {}; // בלי תפריט "שמירה" בלחיצה ארוכה בטלפון

  useEffect(() => {                                                        // מבקשים קישור כשהפריט מוצג
    if (!path) return;
    let alive = true;                                                      // מגן מעדכון אחרי שיצאו מהמסך
    mediaUrl(path).then((u) => { if (alive) { setUrl(u); setErr(null); } },
      (e) => { if (alive) setErr((e as Error).message); });
    return () => { alive = false; };
  }, [path, tick]);

  if (!path) {                                                             // פריט ישן – עדיין בדרייב
    const player = playerUrl(item);
    if ((item.kind === 'video' || item.kind === 'file') && player)
      return <iframe className={'viewer' + (small ? ' small' : '')} src={player} title={shownTitle(item.title)} allow="autoplay; fullscreen" allowFullScreen loading="lazy" />;
    const img = thumbUrl(item);
    if (item.kind === 'image' && img) return <img src={img.replace('w480', 'w1600')} alt={shownTitle(item.title)} style={{ borderRadius: 18 }} />; // תמונה בגודל מלא
    return null;
  }

  if (err) return (                                                        // אין רשת / אין הרשאה
    <p className="note" role="alert">{err} <button className="link" onClick={() => setTick((t) => t + 1)}>לנסות שוב</button></p>);
  const poster = thumbUrl(item) ?? undefined;                              // התמונה הממוזערת – מוצגת עד שהסרטון נטען
  if (!url) return <div className={'viewer' + (small ? ' small' : '')} style={poster ? { backgroundImage: `url("${poster}")`, backgroundSize: 'cover' } : undefined} aria-busy="true" />; // מקום שמור בזמן הטעינה
  if (item.kind === 'video')                                               // סרטון: הנגן של הטלפון עצמו
    return <video className={'viewer' + (small ? ' small' : '')} src={url} poster={poster} controls playsInline preload="metadata" aria-label={shownTitle(item.title)}
      {...(locked ? { controlsList: 'nodownload', disablePictureInPicture: true } : {})} {...noSave} />; // אסור להוריד → בלי "הורדה" בתפריט הנגן
  if (item.kind === 'image') return <img src={url} alt={shownTitle(item.title)} {...noSave} style={{ borderRadius: 18, ...(noSave.style ?? {}) }} />; // תמונה בגודל מלא
  return <a className="btn wide" href={url} target="_blank" rel="noopener">📄 לפתיחת הקובץ</a>; // PDF – נפתח בחלון של הטלפון
}
