// אחרי הכניסה: אם חסרים לקוחות – מציעים להעביר אותם מהטלפון, או מבקשים את קובץ הגיבוי. רואה רק מי שמורשה ללקוחות.
import { useEffect, useRef, useState } from 'react';               // כלים של React
import { addMissing, markPhoneDone, missing, readBackup, type Old } from '../lib/crm-import'; // ההשלמה

const LATER = 'nm2:crmLater';                                      // "לא עכשיו" – עד הפתיחה הבאה

export default function MissingClients() {
  const [need, setNeed] = useState<Awaited<ReturnType<typeof missing>>>(null); // מה חסר
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);                     // בחירת קובץ
  useEffect(() => {
    if (sessionStorage.getItem(LATER)) return;
    let alive = true;
    missing().then((m) => alive && setNeed(m), () => {});          // אין רשת → פשוט לא שואלים עכשיו
    return () => { alive = false; };
  }, []);

  async function run(get: () => Promise<Old>, done?: () => void) { // העברה
    setBusy(true); setMsg(null);
    try {
      const old = await get(); await addMissing(old); done?.();
      setNeed(null); setMsg({ ok: true, text: `הלקוחות כאן ✓ ${old.customers.length} לקוחות ו-${old.orders.length} הזמנות` });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  }
  if (!need) return msg ? <p className="note ok" role="status">{msg.text}</p> : null; // הושלם / אין מה להשלים
  return (
    <section className="missing" aria-label="השלמת הלקוחות">
      <b>{need.kind === 'phone' ? 'מצאנו לקוחות מהאפליקציה הקודמת' : 'חסרים כאן הלקוחות'}</b>
      <p>{need.kind === 'phone'
        ? `בטלפון הזה שמורים ${need.old.customers.length} לקוחות ו-${need.old.orders.length} הזמנות. להעביר אותם לכאן? מה ששמור בטלפון נשאר.`
        : 'בוחרים את קובץ הגיבוי של הלקוחות (השם מתחיל ב"גיבוי-לקוחות"), והכול ייכנס לבד.'}</p>
      {msg && <p className="err" role="alert">{msg.text}</p>}
      <div className="two">
        {need.kind === 'phone'
          ? <button className="btn" disabled={busy} onClick={() => run(async () => need.old, need.whole ? markPhoneDone : undefined)}>{busy ? 'מעביר…' : 'להעביר'}</button>
          : <button className="btn" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'מעלה…' : 'לבחור קובץ'}</button>}
        <button className="btn ghost" disabled={busy} onClick={() => { try { sessionStorage.setItem(LATER, '1'); } catch { /* חסום */ } setNeed(null); setMsg(null); }}>לא עכשיו</button>
      </div>
      <input ref={file} type="file" accept=".json,application/json" hidden aria-label="קובץ גיבוי" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(() => readBackup(f)); }} />
    </section>
  );
}
