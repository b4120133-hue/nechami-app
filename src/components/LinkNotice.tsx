// הודעה קטנה בראש המסך אחרי כניסה מקישור וואטסאפ: "נכנסת" או "הקישור כבר שומש".
import { useEffect, useState } from 'react';                               // כלים של React
import { cameFromLink, linkLogin } from '../lib/supabase';                               // תוצאת הכניסה מהקישור

export function LinkNotice() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); // מה להציג
  useEffect(() => {
    linkLogin.then((err) => {
      if (err) setMsg({ ok: false, text: err });                            // קישור ישן / שומש
      else if (cameFromLink) setMsg({ ok: true, text: 'נכנסת לניהול. מעכשיו הטלפון הזה מחובר' }); // הצליח
    });
  }, []);
  useEffect(() => { if (msg?.ok) { const t = setTimeout(() => setMsg(null), 5000); return () => clearTimeout(t); } }, [msg]); // הודעת הצלחה נעלמת לבד
  if (!msg) return null;
  return (
    <p className={'note link-notice' + (msg.ok ? '' : ' err')} role={msg.ok ? 'status' : 'alert'} onClick={() => setMsg(null)}> {/* שגיאה מוכרזת מיד */}
      {msg.text}
      <button type="button" aria-label="סגירת ההודעה" onClick={() => setMsg(null)}>סגירה</button> {/* סגירה גם במקלדת */}
    </p>
  );
}
