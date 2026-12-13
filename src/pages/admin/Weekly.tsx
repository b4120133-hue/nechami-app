// "סיכום שבועי": כל מה שקרה בקהילה השבוע, במסך אחד – לנחמי. כולל כפתור "להעתיק" כדי לשלוח את זה כהודעה (וואטסאפ וכו').
import { useEffect, useState } from 'react';                              // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { howLong, weeklySummary, type Weekly } from '../../lib/admin';
import { fresh, recall } from '../../lib/memory';                      // מה שכבר נטען – מיד
import { LoadFailed } from '../../components/LoadFailed';

export default function WeeklyPage() {
  return <StaffOnly admin><Inner /></StaffOnly>;                          // רק נחמי
}

const il = (d: string) => d.split('-').reverse().join('.');               // 2026-12-08 → 08.12.2026
const kindName = (k: string) => k === 'video' ? 'סרטון' : k === 'image' ? 'תמונה' : 'טקסט'; // שם סוג בעברית

function asText(w: Weekly): string {                                      // הסיכום כהודעה מוכנה לשליחה
  const diff = w.opens - w.opensPrev;                                     // שינוי מול שבוע שעבר
  const trend = w.opensPrev ? `(${diff >= 0 ? '+' : ''}${diff} מהשבוע שעבר)` : ''; // רק אם יש מול מה להשוות
  const lines = [
    `✨ הקהילה של נחמי – סיכום שבועי`,
    `${il(w.from)}–${il(w.to)}`,
    ``,
    `👀 ${w.opens.toLocaleString('he-IL')} כניסות לאפליקציה ${trend}`.trim(),
    ...(w.people ? [`👩 ${w.people.toLocaleString('he-IL')} אנשים שונים${w.avg !== null ? `, בממוצע ${howLong(w.avg)} בכל כניסה` : ''}`] : []),
    `🆕 ${w.newItems.length} פריטים חדשים עלו לקהילה`,
    `📩 ${w.requests.toLocaleString('he-IL')} בקשות חדשות מהקהל`,
  ];
  if (w.top.length) { lines.push('', '🔥 הכי נצפו השבוע:'); w.top.forEach((t, i) => lines.push(`${i + 1}. ${t.title} – ${t.views.toLocaleString('he-IL')} צפיות`)); }
  return lines.join('\n');
}

function Inner() {
  const [w, setW] = useState<Weekly | null>(() => recall<Weekly>('weekly') ?? null);                        // הנתונים
  const [failed, setFailed] = useState(false);                            // נכשל?
  const [tick, setTick] = useState(0);                                    // "לנסות שוב"
  useEffect(() => { fresh('weekly', weeklySummary).then((v) => { setW(v); setFailed(false); }, () => setFailed(true)); }, [tick]); // טעינה

  if (!w && failed) return <Shell><LoadFailed text="אין חיבור, נסו שוב" onRetry={() => { setFailed(false); setTick((t) => t + 1); }} /></Shell>;
  if (!w) return <Shell><p className="note">טוען…</p></Shell>;
  const diff = w.opens - w.opensPrev;                                     // שינוי כניסות
  return (
    <Shell>
      <p className="note small" style={{ padding: '4px 0' }}>{il(w.from)}–{il(w.to)}</p> {/* תאריכי השבוע */}
      <div className="kpis">
        <div><b>{w.opens.toLocaleString('he-IL')}</b><span>כניסות השבוע</span></div>
        <div><b>{w.newItems.length}</b><span>פריטים חדשים</span></div>
        <div><b>{w.requests.toLocaleString('he-IL')}</b><span>בקשות חדשות</span></div>
      </div>
      {!!w.people && <p className="note small">👩 {w.people.toLocaleString('he-IL')} אנשים שונים השבוע{w.avg !== null && ` · בממוצע ${howLong(w.avg)} בכל כניסה`}</p>}
      {!!w.opensPrev && (                                                  // השוואה לשבוע שעבר (רק אם היה מה למדוד)
        <p className="note small" role="status">
          {diff === 0 ? 'אותו מספר כניסות כמו בשבוע שעבר' : diff > 0 ? `📈 ${diff.toLocaleString('he-IL')} כניסות יותר מהשבוע שעבר` : `📉 ${(-diff).toLocaleString('he-IL')} כניסות פחות מהשבוע שעבר`}
        </p>
      )}

      {!!w.newItems.length && (                                            // מה פורסם השבוע
        <>
          <h2 className="section-title">מה חדש בקהילה השבוע</h2>
          <ul className="plain">{w.newItems.map((i) => <li key={i.id}>{kindName(i.kind)} · {i.title}</li>)}</ul>
        </>
      )}

      {!!w.top.length && (                                                 // הכי נצפים
        <>
          <h2 className="section-title">הכי נצפו השבוע</h2>
          <ol className="top">{w.top.map((t) => <li key={t.id}><span>{t.title}</span><b>{t.views.toLocaleString('he-IL')}</b></li>)}</ol>
        </>
      )}

      {!w.opens && !w.newItems.length && !w.requests && <p className="note">שבוע שקט – עדיין אין מה לסכם. כשתהיה פעילות, היא תופיע כאן</p>}

      <h2 className="section-title">לשלוח את הסיכום</h2>
      <p className="note small">אפשר להעתיק ולשלוח לעצמך או למי שתרצי (וואטסאפ, מייל…)</p>
      <CopyButton text={asText(w)} />                                     {/* הודעה מוכנה להעתקה */}
    </Shell>
  );
}

function CopyButton({ text }: { text: string }) {                         // "להעתיק את הסיכום" + אישור קצר
  const [msg, setMsg] = useState('');                                      // הודעת "הועתק"
  return (
    <>
      <button className="btn wide" onClick={() =>                           // מעתיק ללוח
        navigator.clipboard.writeText(text).then(() => setMsg('הסיכום הועתק ✓ אפשר להדביק בכל מקום'), () => setMsg('לא הצלחנו להעתיק'))}>
        📋 להעתיק את הסיכום
      </button>
      {msg && <p className="note small" role="status">{msg}</p>}           {/* קורא מסך שומע */}
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {             // מסגרת המסך
  return (<><TopBar title="סיכום שבועי" /><main className="page">{children}</main></>);
}
