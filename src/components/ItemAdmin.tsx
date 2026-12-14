// נכנסו לסרטון: כל האפשרויות של ההנהלה ממש מתחתיו (אותה רשימה כמו בפינה ובספרייה).
import { useEffect, useState } from 'react';                      // כלים של React
import EditItem from './EditItem';                               // חלון העריכה
import { ItemActions } from './ItemActions';                     // רשימת האפשרויות
import { fullItem } from '../lib/admin';                         // הפריט המלא
import { prepareDrive } from '../lib/drive';                     // Google מוכן מראש (רק לפריט ישן)
import { drop } from '../lib/memory';
import type { Item } from '../lib/types';

export default function ItemAdmin({ id, onChange }: { id: string; onChange: (patch: Partial<Item>) => void }) {
  const [item, setItem] = useState<Item | null>(null);            // הפריט המלא (כולל מה שהקהל לא מקבל)
  const [edit, setEdit] = useState(false);                       // חלון העריכה פתוח
  useEffect(() => {                                              // מביא את הפריט המלא
    let alive = true;
    prepareDrive();
    fullItem(id).then((i) => alive && setItem(i), () => {});      // לא נטען → פשוט אין כפתורים
    return () => { alive = false; };
  }, [id]);
  if (!item) return null;                                        // עוד לא נטען
  const change = (p: Partial<Item>) => { setItem({ ...item, ...p }); onChange(p); }; // השתנה → כאן ובמסך
  return (
    <section aria-label="ניהול הפריט" style={{ marginTop: 14 }}>
      <h2 className="section-title">אפשרויות</h2>
      <ItemActions item={item} onChange={change} onEdit={() => setEdit(true)} />
      {edit && <EditItem item={item} admin onClose={() => setEdit(false)} onSaved={(p) => { drop('lib:'); drop('today'); change(p); setEdit(false); }} />}
    </section>
  );
}
