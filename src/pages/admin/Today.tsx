// "היום שלי": כל מה שמחכה לנחמי במסך אחד – אישורים, בקשות, מה עולה היום, ומי חייבת כסף.
import { useEffect, useState, type ReactNode } from 'react';      // כלים של React
import { Link } from 'react-router-dom';
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { DayPlan } from '../../components/DayPlan';              // מה מעלים היום / מחר
import { listItems, listRequests, scheduled } from '../../lib/admin'; // הנתונים
import { debts } from '../../lib/debts';                          // חובות (אותו חישוב כמו במסך הלקוחות)
import { ILS, KIND_LABEL, type RequestKind } from '../../lib/forms';
import { fresh, recall } from '../../lib/memory';                 // מיד מהזיכרון, ואז טרי
import { ilLocal, when } from '../../lib/schedule';

function useFresh<T>(key: string, load: () => Promise<T>): T | null | 'err' { // כל חלק נטען לבד – אם אחד נכשל, השאר מוצגים
  const [v, setV] = useState<T | null | 'err'>(() => recall<T>(key) ?? null);
  useEffect(() => {
    let alive = true;
    fresh(key, load).then((x) => alive && setV(x), () => alive && setV((old) => old ?? 'err'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return v;
}
function Box<T>({ title, v, count, children }: { title: string; v: T | null | 'err'; count: (x: T) => number; children: (x: T) => ReactNode }) { // חלק אחד במסך
  const n = v && v !== 'err' ? count(v as T) : 0;                // המספר ליד הכותרת
  return (
    <section className="req">
      <header><b>{title}</b>{!!n && <em className="count">{n}</em>}</header>
      {v === null ? <p className="small">טוען…</p> : v === 'err' ? <p className="err" role="alert">לא נטען. בדקי שיש אינטרנט והיכנסי שוב</p> : children(v as T)}
    </section>
  );
}
const More = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="btn ghost wide" style={{ marginTop: 8 }}>{children}</Link>; // כפתור לרשימה המלאה

export default function Today() {
  return <StaffOnly admin><TodayInner /></StaffOnly>;
}
function TodayInner() {
  const review = useFresh('review', () => listItems({ status: ['pending_review'] }));
  const reqs = useFresh('req:new', () => listRequests('new'));
  const plan = useFresh('today:plan', scheduled);
  const owe = useFresh('today:debts', debts);
  const today = ilLocal(new Date()).slice(0, 10);                 // התאריך בישראל
  const day = (iso?: string | null) => (iso ? ilLocal(iso).slice(0, 10) : ''); // התאריך של פריט מתוזמן
  return (
    <>
      <TopBar title="היום שלי" />
      <main className="page" style={{ paddingTop: 14 }}>
        <DayPlan />
        <Box title="✅ מחכה לאישור שלך" v={review} count={(l) => l.length}>{(l) => !l.length ? <p>אין מה לאשר 🎉</p> : <>
          <ul className="plain">{l.slice(0, 3).map((i) => <li key={i.id}>{i.title}</li>)}</ul><More to="/admin/review">לאישור</More></>}</Box>
        <Box title="📨 בקשות חדשות" v={reqs} count={(l) => l.length}>{(l) => !l.length ? <p>אין בקשות חדשות 🌿</p> : <>
          <ul className="plain">{l.slice(0, 3).map((r) => <li key={r.id}>{KIND_LABEL[r.kind as RequestKind] ?? r.kind} · {r.name}</li>)}</ul><More to="/admin/requests">לבקשות</More></>}</Box>
        <Box title="🗓️ עולה לבד היום" v={plan} count={(l) => l.filter((i) => day(i.publish_at) <= today).length}>{(l) => {
          const now = l.filter((i) => day(i.publish_at) <= today), next = l.find((i) => day(i.publish_at) > today); // היום / הבא בתור
          return <>{now.length ? <ul className="plain">{now.map((i) => <li key={i.id}>{ilLocal(i.publish_at!).slice(11)} · {i.title}</li>)}</ul> : <p>היום לא מתוזמן כלום</p>}
            {next && <p className="small">הבא: {when(next.publish_at!)} · {next.title}</p>}<More to="/admin/library">לספרייה</More></>;
        }}</Box>
        <Box title="💰 נשאר לשלם" v={owe} count={(d) => d.list.length}>{(d) => !d.any ? <p>הלקוחות עוד לא הועברו לכאן</p> : !d.list.length ? <p>הכול שולם 🎉</p> : <>
          <p>סה״כ <b>{ILS(d.list.reduce((t, x) => t + x.sum, 0))}</b></p>
          <ul className="plain">{d.list.slice(0, 5).map((x) => <li key={x.id}>{x.name} · <b>{ILS(x.sum)}</b></li>)}</ul>
          <a className="btn ghost wide" style={{ marginTop: 8 }} href={`${import.meta.env.BASE_URL}crm/`}>ללקוחות</a></>}</Box>
      </main>
    </>
  );
}
