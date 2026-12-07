// "כמה נכנסו": כניסות לאפליקציה בכל יום, ומה הכי נצפה. גם כלי מכירה: "הפרסום שלך נצפה X פעמים".
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { listItems, stats } from '../../lib/admin';
import type { Item } from '../../lib/types';
import { LoadFailed } from '../../components/LoadFailed';              // הודעת "לא הצלחנו לטעון"

export default function Stats() {
  return <StaffOnly admin><StatsInner /></StaffOnly>;
}

function StatsInner() {
  const [s, setS] = useState<Awaited<ReturnType<typeof stats>> | null>(null); // הנתונים
  const [items, setItems] = useState<Item[]>([]);                          // לשמות הפריטים
  const [failed, setFailed] = useState(false);                             // העדכון האחרון נכשל?
  const [tick, setTick] = useState(0);                                     // "לנסות שוב"
  useEffect(() => {
    const load = () => stats(30).then((v) => { setS(v); setFailed(false); }, () => setFailed(true)); // 30 יום אחורה; נכשל → לא מאפסים ל-0, רק מסמנים
    load();
    listItems({ status: ['published', 'archived'], limit: 500 }).then(setItems, () => {});
    const again = () => { if (document.visibilityState === 'visible') load(); }; // חוזרים לאפליקציה → מספרים עדכניים
    document.addEventListener('visibilitychange', again);
    const t = setInterval(load, 60_000);                                   // ומתעדכן לבד כל דקה כשהמסך פתוח
    return () => { document.removeEventListener('visibilitychange', again); clearInterval(t); };
  }, [tick]);

  const days = useMemo(() => {                                             // 30 הימים האחרונים, כולל ימים בלי כניסות
    const out: [string, number][] = [];
    const [y, m, dd] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).split('-').map(Number); // היום בישראל
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1, dd - i)).toISOString().slice(0, 10); // לוח שנה נקי – בלי קפיצה במעבר שעון קיץ/חורף
      out.push([d, s?.byDay[d] ?? 0]);
    }
    return out;
  }, [s]);
  const max = Math.max(1, ...days.map(([, n]) => n));                      // הגובה של העמודה הכי גבוהה
  const today = days[days.length - 1][1];                                  // היום
  const week = days.slice(-7).reduce((t, [, n]) => t + n, 0);              // 7 ימים
  const month = days.reduce((t, [, n]) => t + n, 0);                       // 30 יום
  const top = Object.entries(s?.byItem ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 15); // הכי נצפים

  return (
    <>
      <TopBar title="כמה נכנסו" />
      <main className="page">
        {!s && failed ? <LoadFailed text="אין חיבור, נסו שוב" onRetry={() => { setFailed(false); setTick((t) => t + 1); }} /> // אין נתונים בכלל
          : !s ? <p className="note">טוען…</p> : (
          <>
            {failed && <p className="note small" role="status">לא הצלחנו לעדכן עכשיו – המספרים מהבדיקה הקודמת. ננסה שוב לבד בעוד דקה</p>} {/* עדכון נכשל, הנתונים הישנים נשארים */}
            <div className="kpis">
              <div><b>{today.toLocaleString('he-IL')}</b><span>היום</span></div>
              <div><b>{week.toLocaleString('he-IL')}</b><span>השבוע</span></div>
              <div><b>{month.toLocaleString('he-IL')}</b><span>30 יום</span></div>
            </div>
            {!month && <p className="note small">עוד אין כניסות ב-30 הימים האחרונים. כשהקהל ייכנס, המספרים יופיעו כאן</p>} {/* אין עדיין נתונים */}
            <h2 className="section-title">כניסות בכל יום</h2>
            <div className="bars" role="img" aria-label={`כניסות ב-30 הימים האחרונים, סה״כ ${month}`}>
              {days.map(([d, n]) => <i key={d} style={{ height: `${(n / max) * 100}%` }} title={`${d}: ${n}`} />)}
            </div>
            <h2 className="section-title">הכי נצפים (30 יום)</h2>
            {!top.length ? <p className="note">עוד אין צפיות בפריטים בחודש האחרון</p> : (
              <ol className="top">{top.map(([id, n]) => (
                <li key={id}><span>{items.find((i) => i.id === id)?.title ?? 'פריט'}</span><b>{n.toLocaleString('he-IL')}</b></li>))}</ol>
            )}
            <p className="note small">כל פתיחה של האפליקציה נספרת פעם אחת בביקור, וכל צפייה בפריט נספרת פעם אחת בביקור.</p>
          </>
        )}
      </main>
    </>
  );
}
