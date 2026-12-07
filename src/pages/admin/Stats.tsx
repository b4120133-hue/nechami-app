// "כמה נכנסו": כניסות לאפליקציה בכל יום, ומה הכי נצפה. גם כלי מכירה: "הפרסום שלך נצפה X פעמים".
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { listItems, stats } from '../../lib/admin';
import type { Item } from '../../lib/types';

export default function Stats() {
  return <StaffOnly admin><StatsInner /></StaffOnly>;
}

function StatsInner() {
  const [s, setS] = useState<Awaited<ReturnType<typeof stats>> | null>(null); // הנתונים
  const [items, setItems] = useState<Item[]>([]);                          // לשמות הפריטים
  useEffect(() => {
    const load = () => stats(30).then(setS, () => setS({ byDay: {}, byItem: {} })); // 30 יום אחורה
    load();
    listItems({ status: ['published', 'archived'], limit: 500 }).then(setItems, () => {});
    const again = () => { if (document.visibilityState === 'visible') load(); }; // חוזרים לאפליקציה → מספרים עדכניים
    document.addEventListener('visibilitychange', again);
    const t = setInterval(load, 60_000);                                   // ומתעדכן לבד כל דקה כשהמסך פתוח
    return () => { document.removeEventListener('visibilitychange', again); clearInterval(t); };
  }, []);

  const days = useMemo(() => {                                             // 30 הימים האחרונים, כולל ימים בלי כניסות
    const out: [string, number][] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // YYYY-MM-DD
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
        {!s ? <p className="note">טוען…</p> : (
          <>
            <div className="kpis">
              <div><b>{today.toLocaleString('he-IL')}</b><span>היום</span></div>
              <div><b>{week.toLocaleString('he-IL')}</b><span>השבוע</span></div>
              <div><b>{month.toLocaleString('he-IL')}</b><span>30 יום</span></div>
            </div>
            <h2 className="section-title">כניסות בכל יום</h2>
            <div className="bars" role="img" aria-label={`כניסות ב-30 הימים האחרונים, סה״כ ${month}`}>
              {days.map(([d, n]) => <i key={d} style={{ height: `${(n / max) * 100}%` }} title={`${d}: ${n}`} />)}
            </div>
            <h2 className="section-title">הכי נצפים (30 יום)</h2>
            {!top.length ? <p className="note">עוד אין צפיות</p> : (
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
