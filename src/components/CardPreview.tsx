// תצוגה מקדימה של כרטיסי סטטוס: קטנים ברשימה, ולחיצה פותחת בגודל מלא (לבדוק שהכול בסדר לפני שמפרסמים).
import { useMemo, useState } from 'react';

export function CardPreview({ cards }: { cards: HTMLCanvasElement[] }) {
  const urls = useMemo(() => cards.map((c) => c.toDataURL('image/jpeg', 0.85)), [cards]); // כל כרטיס כתמונה
  const [open, setOpen] = useState<number | null>(null);                  // איזה כרטיס פתוח בגדול
  return (
    <>
      <div className="card-prev">
        {urls.map((u, i) => <button key={i} type="button" className="card-prev-btn" onClick={() => setOpen(i)} aria-label={`לראות בגדול: כרטיס ${i + 1}`}><img src={u} alt="" /><span>🔍 לראות בגדול</span></button>)}
      </div>
      {open !== null && (
        <div className="card-full" role="dialog" aria-modal="true" aria-label="הכרטיס בגודל מלא" onClick={() => setOpen(null)}>
          <img src={urls[open]} alt={`כרטיס ${open + 1}`} />
          <div className="card-full-bar">
            {urls.length > 1 && <button className="btn ghost" onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % urls.length); }}>הכרטיס הבא ←</button>}
            <button className="btn" onClick={() => setOpen(null)}>✕ לסגור</button>
          </div>
        </div>
      )}
    </>
  );
}
