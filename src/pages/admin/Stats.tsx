// "כמה נכנסו": כניסות לאפליקציה בכל יום ובכל שעה, אנשים שונים, הורדות, ומה הכי נצפה. גם כלי מכירה: "הפרסום שלך נצפה X פעמים".
// סדר המסך: מספרים בקצרה → הורדות → גרף לפי ימים (צבעוני) → גרף לפי שעות → אנשים וזמן → הכי נצפים והכי אהובים.
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { howLong, listItems, stats, visitStats, type VisitStats } from '../../lib/admin';
import type { Item } from '../../lib/types';
import { likeCounts } from '../../lib/likes';                          // ❤️
import { useCached } from '../../lib/cache';
import { fresh, recall } from '../../lib/memory';                      // מה שכבר נטען – מיד
import { LoadFailed } from '../../components/LoadFailed';              // הודעת "לא הצלחנו לטעון"
import { israelDay, visitSeries, type Series } from '../../lib/stats-hours'; // ימים, שעות והורדות מהשרת
import { BarChart, Legend, type Bar } from '../../components/stats/BarChart'; // הגרף

type Stats30 = Awaited<ReturnType<typeof stats>>;                         // כניסות לפי יום + צפיות לפי פריט
type Row = { day: string; visits: number; people?: number; installed?: number }; // יום אחד בגרף
const num = (n: number) => n.toLocaleString('he-IL');                      // 1234 → 1,234
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];               // ימי השבוע (ראשון = 0)
const DAY_TONES = WEEKDAYS.map((_, i) => `st-d${i}`);                      // צבע לכל יום בשבוע
const PARTS: [from: number, tone: string, text: string][] = [              // חלקי היום וצבע לכל אחד
  [0, 'st-h0', 'לילה'], [6, 'st-h1', 'בוקר'], [12, 'st-h2', 'צהריים'], [18, 'st-h3c', 'ערב'],
];
const partOf = (h: number) => [...PARTS].reverse().find(([f]) => h >= f)!; // לאיזה חלק ביום שייכת השעה
const hourText = (h: number) => `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`; // "20:00–21:00"
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }); // "יום רביעי, 23.12"
const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }); // "23.12.2026"
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();    // 0 = ראשון

export default function Stats() {
  return <StaffOnly admin><StatsInner /></StaffOnly>;
}

function StatsInner() {
  const [s, setS] = useState<Stats30 | null>(() => recall<Stats30>('stats') ?? null); // הנתונים
  const [items, setItems] = useState<Item[]>(() => recall<Item[]>('statItems') ?? []);                          // לשמות הפריטים
  const [v, setV] = useState<VisitStats | null>(() => recall<VisitStats>('visitStats') ?? null);                      // אנשים שונים וזמן שהייה
  const [s14, setS14] = useState<Series | null>(() => recall<Series>('series14') ?? null); // ימים ושעות – 14 יום
  const [s30, setS30] = useState<Series | null>(() => recall<Series>('series30') ?? null); // ימים ושעות – 30 יום
  const [seriesOff, setSeriesOff] = useState(false);                       // הסיכום החדש לא הגיע
  const likes = useCached('likes', likeCounts);                             // כמה לבבות לכל פריט
  const loved = Object.entries(likes.data ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 10); // הכי אהובים
  const [failed, setFailed] = useState(false);                             // העדכון האחרון נכשל?
  const [tick, setTick] = useState(0);                                     // "לנסות שוב"
  const [range, setRange] = useState<14 | 30>(14);                         // כמה ימים בגרף
  const [hourMode, setHourMode] = useState<'today' | 'range'>('range');    // שעות של היום או של כל הטווח
  useEffect(() => {
    const load = () => {
      fresh('visitStats', visitStats).then(setV, () => {});                // אנשים וזמן (תוספת – לא מפילה את המסך)
      fresh('series14', () => visitSeries(14)).then((x) => { setS14(x); setSeriesOff(false); }, () => setSeriesOff(true)); // ימים ושעות
      fresh('series30', () => visitSeries(30)).then(setS30, () => setSeriesOff(true));
      return fresh('stats', () => stats(30)).then((v) => { setS(v); setFailed(false); }, () => setFailed(true)); // 30 יום אחורה; נכשל → לא מאפסים ל-0, רק מסמנים
    };
    load();
    fresh('statItems', () => listItems({ status: ['published', 'archived'], limit: 500 })).then(setItems, () => {});
    const again = () => { if (document.visibilityState === 'visible') load(); }; // חוזרים לאפליקציה → מספרים עדכניים
    document.addEventListener('visibilitychange', again);
    const t = setInterval(load, 60_000);                                   // ומתעדכן לבד כל דקה כשהמסך פתוח
    return () => { document.removeEventListener('visibilitychange', again); clearInterval(t); };
  }, [tick]);

  const days = useMemo<Row[]>(() => {                                      // 30 הימים האחרונים, כולל ימים בלי כניסות
    const out: Row[] = [];
    const [y, m, dd] = israelDay().split('-').map(Number);                 // היום בישראל
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1, dd - i)).toISOString().slice(0, 10); // לוח שנה נקי – בלי קפיצה במעבר שעון קיץ/חורף
      const x = s30?.days.find((r) => r.day === d);                        // מהסיכום החדש (אם הגיע)
      out.push(x ? { day: d, visits: x.visits, people: x.people, installed: x.installed } // ביקורים, אנשים והורדות
        : { day: d, visits: s?.byDay[d] ?? 0 });                           // אחרת: פתיחות מהספירה הישנה
    }
    return out;
  }, [s, s30]);
  const sum = (list: Row[]) => list.reduce((t, r) => t + r.visits, 0);     // סכום כניסות
  const today = days[29], yesterday = days[28];                           // היום ואתמול
  const week = sum(days.slice(-7)), weekBefore = sum(days.slice(-14, -7)); // 7 ימים, ו-7 הימים שלפניהם
  const month = sum(days);                                                 // 30 יום
  const shown = days.slice(-range);                                        // הימים שבגרף
  const series = range === 14 ? s14 : s30;                                 // השעות לטווח שנבחר
  const top = Object.entries(s?.byItem ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 15); // הכי נצפים
  const title = (id: string) => items.find((i) => i.id === id)?.title ?? 'פריט'; // שם הפריט
  const inst = (s30 ?? s14)?.installs;                                     // הורדות

  return (
    <>
      <TopBar title="כמה נכנסו" />
      <main className="page stats-page">
        {!s && failed ? <LoadFailed text="אין חיבור, נסו שוב" onRetry={() => { setFailed(false); setTick((t) => t + 1); }} /> // אין נתונים בכלל
          : !s ? <p className="note">טוען…</p> : (
          <>
            {failed && <p className="note small" role="status">לא הצלחנו לעדכן עכשיו – המספרים מהבדיקה הקודמת. ננסה שוב לבד בעוד דקה</p>} {/* עדכון נכשל, הנתונים הישנים נשארים */}

            <h2 className="section-title">בקצרה</h2>                    {/* 1. המספרים החשובים */}
            <div className="st-tiles">
              <Tile name="היום" n={today.visits} people={today.people ?? v?.people.today} />
              <Tile name="אתמול" n={yesterday.visits} people={yesterday.people} />
              <Tile name="7 ימים" n={week} people={v?.people.week}
                more={weekBefore ? change(week, weekBefore) : undefined} />        {/* השוואה רק כשיש שבוע קודם */}
              <Tile name="30 יום" n={month} people={v?.people.month} />
            </div>
            {!month && <p className="note small">עוד אין כניסות ב-30 הימים האחרונים. כשהקהל ייכנס, המספרים יופיעו כאן</p>} {/* אין עדיין נתונים */}

            {inst && <>                                                    {/* 2. כמה הורידו את האפליקציה */}
              <h2 className="section-title">הורידו את האפליקציה</h2>
              <div className="st-tiles three">
                <Tile name="מההתחלה" n={inst.all} unit="הורדות" />
                <Tile name="7 ימים" n={inst.week} unit="הורדות" />
                <Tile name="היום" n={inst.today} unit="הורדות" />
              </div>
              <p className="note small">{inst.since
                ? `סופרים מ-${shortDate(israelDay(new Date(inst.since)))}. מי שהוריד לפני כן לא נכלל במספר, ולכן המספר האמיתי גבוה יותר`
                : 'הספירה מתחילה מעכשיו. מי שהוריד עד היום לא נכלל, ולכן המספר האמיתי גבוה יותר'}</p>
            </>}

            <h2 className="section-title">כניסות בכל יום</h2>            {/* 3. גרף צבעוני לפי ימים */}
            <div className="tabs" role="group" aria-label="כמה ימים להציג">
              {([14, 30] as const).map((r) => (
                <button key={r} className={'tab' + (r === range ? ' on' : '')} aria-pressed={r === range} onClick={() => setRange(r)}>{r} יום</button>))}
            </div>
            <DayChart days={shown} />

            <h2 className="section-title">כניסות לפי שעה</h2>             {/* 4. באיזו שעה נכנסים */}
            <div className="tabs" role="group" aria-label="אילו שעות להציג">
              <button className={'tab' + (hourMode === 'today' ? ' on' : '')} aria-pressed={hourMode === 'today'} onClick={() => setHourMode('today')}>היום</button>
              <button className={'tab' + (hourMode === 'range' ? ' on' : '')} aria-pressed={hourMode === 'range'} onClick={() => setHourMode('range')}>{range} הימים האחרונים</button>
            </div>
            {series ? <HourChart hours={series.hours.map((h) => (hourMode === 'today' ? h.today : h.range))}
              when={hourMode === 'today' ? 'היום' : `ב-${range} הימים האחרונים`} oneDay={hourMode === 'today'} />
              : seriesOff ? <p className="note small">הפירוט לפי שעות לא נטען עכשיו. שאר המספרים מעודכנים</p> // אין חיבור / אין הרשאה
              : <p className="note small">טוען שעות…</p>}

            {v && <People v={v} />}                                        {/* 5. אנשים שונים וזמן */}

            <h2 className="section-title">הכי נצפים (30 יום)</h2>          {/* 6. רשימות */}
            <section className="st-card">
              {!top.length ? <p className="note">עוד אין צפיות בפריטים בחודש האחרון</p> : (
                <ol className="top st-rank">{top.map(([id, n]) => (
                  <li key={id}><span>{title(id)}</span><b>{num(n)}</b></li>))}</ol>
              )}
            </section>
            {!!loved.length && <>
              <h2 className="section-title">הכי אהובים</h2>
              <section className="st-card">
                <ol className="top st-rank">{loved.map(([id, n]) => (
                  <li key={id}><span>{title(id)}</span><b>{num(n)} ❤️</b></li>))}</ol>
              </section>
            </>}
            <p className="note small">כל פתיחה של האפליקציה נספרת פעם אחת בביקור, וכל צפייה בפריט נספרת פעם אחת בביקור. צוות מחובר לא נספר. השעות לפי שעון ישראל.</p>
          </>
        )}
      </main>
    </>
  );
}

function change(now: number, before: number): string {                    // שינוי לעומת 7 הימים הקודמים
  const p = Math.round(((now - before) / before) * 100);                   // אחוז השינוי
  return p === 0 ? 'כמו בשבוע הקודם' : `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}% מהשבוע הקודם`; // למעלה / למטה
}

function Tile({ name, n, people, more, unit = 'כניסות' }: { name: string; n: number; people?: number; more?: string; unit?: string }) { // ריבוע מספר אחד
  return (
    <div className="st-tile">
      <span className="st-name">{name}</span>                            {/* התקופה */}
      <b>{num(n)}</b>                                                      {/* המספר */}
      <span className="st-unit">{unit}</span>
      {people !== undefined && <span className="st-sub">{num(people)} אנשים</span>} {/* כמה אנשים שונים (אם ידוע) */}
      {more && <span className="st-sub">{more}</span>}                     {/* שינוי מהשבוע הקודם */}
    </div>
  );
}

function DayChart({ days }: { days: Row[] }) {                             // גרף הימים: כל יום בשבוע בצבע משלו
  const total = days.reduce((t, r) => t + r.visits, 0);                    // סך הכול
  const installs = days.reduce((t, r) => t + (r.installed ?? 0), 0);       // הורדות בטווח
  const best = days.reduce((a, b) => (b.visits > a.visits ? b : a), days[0]); // היום הכי עמוס
  const few = days.length <= 14;                                           // מעט ימים → מספר מעל כל עמודה
  const bars: Bar[] = days.map((r, i) => ({                                // עמודה לכל יום
    key: r.day, value: r.visits, tone: DAY_TONES[weekday(r.day)], inner: r.installed,
    title: `${dayName(r.day)}: ${num(r.visits)} כניסות` + (r.people !== undefined ? `, ${num(r.people)} אנשים` : '') + (r.installed ? `, ${num(r.installed)} הורידו` : ''),
    label: few || (days.length - 1 - i) % 3 === 0 ? String(Number(r.day.slice(8))) : undefined, // תאריך (ב-30 יום: היום וכל יום שלישי אחורה)
    showValue: few || r.day === best.day || i === days.length - 1,         // ב-30 יום: רק השיא והיום
    strong: i === days.length - 1,                                         // היום מודגש
  }));
  const summary = `${days.length} הימים האחרונים: ${num(total)} כניסות, בממוצע ${num(Math.round(total / days.length))} ביום.` +
    (best.visits ? ` הכי עמוס: ${dayName(best.day)} עם ${num(best.visits)}.` : '') + // סיכום במילים
    (installs ? ` הורידו את האפליקציה: ${num(installs)}.` : '');
  return (
    <section className="st-card">
      <p className="st-summary">{summary}</p>
      <BarChart bars={bars} label={`גרף כניסות לפי יום. ${summary}`} />
      <Legend items={[...WEEKDAYS.map((w, i): [string, string] => [DAY_TONES[i], w]), ...(installs ? [['st-inst', 'הורידו'] as [string, string]] : [])]} /> {/* איזה צבע לאיזה יום, ופס זהב = הורדות */}
      <details className="st-more">
        <summary>כל המספרים</summary>
        <ol className="st-list">{[...days].reverse().map((r) => (          // מהיום אחורה
          <li key={r.day}><span>{dayName(r.day)}</span><b>{num(r.visits)}{r.people !== undefined && ` · ${num(r.people)} אנשים`}{!!r.installed && ` · ${num(r.installed)} הורידו`}</b></li>))}</ol>
      </details>
    </section>
  );
}

function HourChart({ hours, when, oneDay }: { hours: number[]; when: string; oneDay: boolean }) { // גרף 24 השעות
  const total = hours.reduce((t, n) => t + n, 0);                          // סך הכול
  if (!total) return <section className="st-card"><p className="note">עוד אין כניסות {when}</p></section>; // אין מה להראות
  const peak = hours.indexOf(Math.max(...hours));                          // השעה הכי עמוסה
  const bars: Bar[] = hours.map((n, h) => ({                               // עמודה לכל שעה (0 מימין)
    key: String(h), value: n, tone: partOf(h)[1], title: `${hourText(h)}: ${num(n)} כניסות`,
    label: h % 3 === 0 ? String(h) : undefined,                            // כיתוב כל 3 שעות
    showValue: h === peak || oneDay,                                       // היום: כל מספר; טווח: רק השיא
    strong: h === peak,
  }));
  const parts = PARTS.map(([f, , text], i) => {                            // כמה בכל חלק של היום
    const to = PARTS[i + 1]?.[0] ?? 24;                                    // עד איזו שעה
    return `${text} ${num(hours.slice(f, to).reduce((t, n) => t + n, 0))}`;
  }).join(', ');
  const summary = `${when}: ${num(total)} כניסות. הכי עמוס בין ${hourText(peak)} (${num(hours[peak])}). ${parts}.`; // סיכום במילים
  return (
    <section className="st-card">
      <p className="st-summary">{summary}</p>
      <BarChart bars={bars} label={`גרף כניסות לפי שעה. ${summary}`} />
      <Legend items={PARTS.map(([f, tone, text], i) => [tone, `${text} ${f}–${PARTS[i + 1]?.[0] ?? 24}`])} /> {/* צבע לכל חלק ביום */}
      <details className="st-more">
        <summary>כל השעות</summary>
        <ol className="st-list">{hours.map((n, h) => n ? (                 // רק שעות שהיו בהן כניסות
          <li key={h}><span>{hourText(h)}</span><b>{num(n)}</b></li>) : null)}</ol>
      </details>
    </section>
  );
}

function People({ v }: { v: VisitStats }) {                                // אנשים שונים, כמה חוזרים, וכמה זמן נשארים
  return (
    <>
      <h2 className="section-title">אנשים שונים</h2>
      <section className="st-card">
        <p className="st-summary">מההתחלה: {num(v.people.all)} אנשים</p>   {/* כולם, מאז שהתחלנו לספור */}
        <h3 className="st-h3">כמה פעמים כל אחד נכנס (30 יום)</h3>
        <div className="kpis st-in">
          <div><b>{num(v.freq.once)}</b><span>פעם אחת</span></div>
          <div><b>{num(v.freq.few)}</b><span>2–4 פעמים</span></div>
          <div><b>{num(v.freq.many)}</b><span>5 ומעלה</span></div>
        </div>
        {!!v.top.length && (
          <>
            <h3 className="st-h3">המבקרים הכי קבועים (30 יום)</h3>
            <ol className="top st-rank">{v.top.map((t, i) => (
              <li key={i}><span>מבקר {i + 1}{t.seconds !== null && ` · ${howLong(t.seconds)} סך הכול`}</span><b>{num(t.visits)} כניסות</b></li>))}</ol>
          </>
        )}
      </section>
      <h2 className="section-title">זמן ממוצע בכניסה</h2>
      <div className="kpis">
        <div><b>{howLong(v.avg.today)}</b><span>היום</span></div>
        <div><b>{howLong(v.avg.week)}</b><span>7 ימים</span></div>
        <div><b>{howLong(v.avg.month)}</b><span>30 יום</span></div>
      </div>
      <p className="note small">סך הכול היום: {howLong(v.totalToday)}</p>
      <p className="note small">הספירה בלי שמות ובלי טלפונים. כל טלפון נחשב אדם אחד, ולכן המספרים הם בערך.</p>
    </>
  );
}
