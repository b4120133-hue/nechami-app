// לוגו של העסק בקופון: אם כבר שמור לוגו לעסק הזה (מקופון קודם) – לוקחים אותו לבד. אם לא – מבקשים להעלות.
import { useEffect, useState } from 'react';                               // כלים של React
import { savedLogo } from '../lib/coupon';                                 // חיפוש לוגו שמור לפי שם העסק
import { SUPABASE_URL } from '../config';                                  // כתובת האחסון

const pub = (p: string) => `${SUPABASE_URL}/storage/v1/object/public/thumbs/${p}`; // הלוגו מהדלי הציבורי

export function LogoPicker({ store, current, file, onFile, onSaved }: {
  store: string;                                                           // שם העסק (לפיו מחפשים)
  current?: string | null;                                                 // הלוגו שכבר יש לקופון הזה (בעריכה)
  file: File | null;                                                       // לוגו חדש שנבחר
  onFile: (f: File | null) => void;                                        // נבחר לוגו חדש
  onSaved: (path: string | null) => void;                                  // נמצא לוגו שמור (או לא)
}) {
  const [saved, setSaved] = useState<string | null>(null);                 // הלוגו השמור שנמצא
  const [look, setLook] = useState(false);                                 // מחפש כרגע
  useEffect(() => {                                                        // כל פעם ששם העסק משתנה – מחפשים (אחרי הפסקה קצרה בהקלדה)
    if (current) return;                                                   // לקופון כבר יש לוגו – לא מחפשים
    let live = true; setLook(true);
    const t = setTimeout(() => savedLogo(store).then((p) => { if (live) { setSaved(p); onSaved(p); setLook(false); } }, () => { if (live) setLook(false); }), 500);
    return () => { live = false; clearTimeout(t); };
  }, [store, current]); // eslint-disable-line react-hooks/exhaustive-deps
  const [preview, setPreview] = useState<string | null>(null);             // תצוגה של הקובץ החדש
  useEffect(() => { if (!file) { setPreview(null); return; } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  const shown = preview ?? (current ? pub(current) : saved ? pub(saved) : null); // מה מציגים
  const note = file ? 'לוגו חדש ✓' : current ? 'הלוגו של הקופון' : saved ? 'לקחנו את הלוגו ששמור לעסק הזה ✓' : look ? 'מחפשים לוגו שמור…' : store.trim().length >= 2 ? 'אין עדיין לוגו לעסק הזה. כדאי להעלות' : 'הלוגו של העסק';
  return (
    <div className="field logo-pick">
      <span>לוגו של העסק</span>
      <div className="logo-row">
        {shown ? <img src={shown} alt="הלוגו של העסק" className="coupon-logo" /> : <span className="coupon-logo empty" aria-hidden="true">🏷️</span>}
        <span className="small">{note}</span>
      </div>
      <label className="btn ghost wide">{shown ? '🔄 להחליף לוגו' : '⬆️ להעלות לוגו'}
        <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0] ?? null)} aria-label={shown ? 'להחליף לוגו' : 'להעלות לוגו'} /></label>
    </div>
  );
}
