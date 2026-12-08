// כפתור "🔔 לקבל התראה כשעולה משהו חדש" במסך הבית. אחרי ההרשמה – שורה קטנה "ההתראות פעילות · לבטל".
// אייפון בדפדפן (לא מהמסך הבית) – הסבר קצר איך מוסיפים למסך הבית. דפדפן שלא תומך – לא מוצג כלום.
import { useEffect, useState } from 'react';                     // כלים של React
import { pushState, subscribePush, unsubscribePush, type PushState } from '../lib/push'; // ההתראות

export function PushButton() {
  const [st, setSt] = useState<PushState | null>(null);           // מצב הטלפון (null = עוד בודקים)
  const [busy, setBusy] = useState(false);                        // באמצע
  const [err, setErr] = useState<string | null>(null);            // שגיאה ברורה
  useEffect(() => { pushState().then(setSt, () => setSt('unsupported')); }, []); // בודקים פעם אחת

  async function on() {                                           // הרשמה (מתוך הלחיצה – חובה לחלון האישור)
    setBusy(true); setErr(null);
    try { await subscribePush(); setSt('on'); }
    catch (e) { setErr((e as Error).message); setSt(await pushState().catch(() => 'off' as const)); }
    setBusy(false);
  }
  async function off() {                                          // ביטול
    setBusy(true); setErr(null);
    try { await unsubscribePush(); setSt('off'); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  if (!st || st === 'unsupported') return null;                   // אין מה להציג
  return (
    <section style={{ margin: '14px 0 4px' }} aria-label="התראות">
      {st === 'off' && <button className="btn ghost wide" disabled={busy} onClick={on}>{busy ? 'רגע…' : '🔔 לקבל התראה כשעולה משהו חדש'}</button>}
      {st === 'on' && (
        <p className="note small">🔔 ההתראות פעילות בטלפון הזה ·{' '}
          <button className="linkish" disabled={busy} onClick={off} style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', padding: 4, minHeight: 32, font: 'inherit' }}>לבטל</button>
        </p>)}
      {st === 'ios-install' && <p className="note small">🔔 רוצות התראה כשעולה משהו חדש? באייפון: לוחצים על כפתור השיתוף ⬆️ ← „הוספה למסך הבית”, ופותחים את האפליקציה משם.</p>}
      {st === 'denied' && <p className="note small">🔕 ההתראות חסומות בטלפון הזה. אפשר לפתוח אותן בהגדרות הדפדפן ← התראות.</p>}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}
