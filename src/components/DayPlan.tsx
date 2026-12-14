// "מה מעלים היום" במסך "היום שלי": כל הדברים היומיים לפי סדר היום, ומכל אחד שיתוף לסטטוס במקום.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShareStatus } from './ShareStatus';                      // להכין ולשתף לסטטוס
import { listItems, scheduled } from '../lib/admin';
import { ilLocal } from '../lib/schedule';                       // שעון ישראל
import { STUDIO_URL } from './Menu';
import { thumbUrl } from '../lib/media';
import { fresh, recall } from '../lib/memory';
import { dayOf } from '../lib/months';
import { sharedToday, tehillimSent } from '../lib/shared';      // מה כבר שותף
import { addDay, dayName, ilToday } from '../lib/weather';
import type { Item } from '../lib/types';

const ORDER: [RegExp, number][] = [[/^בוקר טוב/, 1], [/^משהו מעניין/, 3], [/^יצירה/, 5], [/^(לילה|ערב) טוב/, 9]]; // מקום ביום, לפי תחילת השם
const place = (t: string) => ORDER.find(([r]) => r.test(t))?.[1] ?? 6;
const hourPlace = (at: string) => { const h = +ilLocal(at).slice(11, 13); return h < 10 ? 1.5 : h < 15 ? 4 : h < 19 ? 6 : 9.5; }; // מתוזמן בלי שם מוכר: לפי השעה
const rank = (i: Item) => { const p = place(i.title); return p === 6 && i.publish_at ? hourPlace(i.publish_at) : p; };
const planned = (i: Item, day: string, today: boolean) => { const d = i.publish_at ? ilLocal(i.publish_at).slice(0, 10) : ''; return !!d && (d === day || (today && d < day)); }; // עולה לבד ביום הזה (או מחכה מאתמול, למשל משבת)
async function load(tag: string): Promise<Item[]> {                // לפי התאריך שבשם, ומה שתוזמן – רשימה אחת בלי כפילויות
  const [named, plan] = await Promise.all([listItems({ q: tag }), scheduled()]);
  return [...named, ...plan.filter((p) => !named.some((n) => n.id === p.id))];
}
const clean = (t: string) => t.replace(/\s*\d{2}\.\d{2}\.\d{2,4}\s*/, ' ').replace(/^(.{2,14}?) [–-] /, '$1: ').trim(); // בלי התאריך – הוא כבר בכותרת

export function DayPlan() {
  const [plus, setPlus] = useState(0);                            // היום / מחר
  const day = addDay(ilToday(), plus), key = 'today:day:' + day, tag = `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(2, 4)}`; // 14.12.26
  const [got, setGot] = useState<{ day: string; list: Item[] | 'err' } | null>(null);
  const [open, setOpen] = useState<string | null>(null);          // השורה שנפתחה
  useEffect(() => {
    let alive = true; setOpen(null);
    fresh(key, () => load(tag)).then((list) => alive && setGot({ day, list }), () => alive && setGot({ day, list: 'err' }));
    return () => { alive = false; };
  }, [key, tag, day]);
  const [sent, setSent] = useState(sharedToday);                  // מה כבר שותף היום
  const ok = <span className="st published">✓ שותף היום</span>;
  const list = got?.day === day ? got.list : recall<Item[]>(key) ?? null;
  const items = list && list !== 'err' ? list.filter((i) => (dayOf(i.title) === day || planned(i, day, !plus)) && ['draft', 'published'].includes(i.status)) : [];
  const shabbat = new Date(day + 'T12:00:00Z').getUTCDay() === 6;  // בשבת רק מזג אוויר (למוצאי שבת)
  const own = plus ? [] : shabbat ? [{ n: 8, to: 'weather' }] : [{ n: 2, to: 'teh' }, { n: 8, to: 'weather' }]; // הדפים מכינים את עצמם באותו יום, לכן לא ב"מחר"
  const rows = [...items.map((i) => ({ n: rank(i), i })), ...own].sort((a, b) => a.n - b.n) as { n: number; i?: Item; to?: string }[];
  const pages: Record<string, [string, string]> = { weather: ['מזג אוויר למחר', 'דף מוכן עם נחמית, להעלות לפני לילה טוב'] };
  return (
    <section className="req" aria-label="מה מעלים">
      <header><b>מה מעלים {plus ? 'מחר' : 'היום'} · {dayName(day)} {+day.slice(8)}.{+day.slice(5, 7)}</b></header>
      <div className="tabs">{['היום', 'מחר'].map((l, n) => <button key={l} className={'tab' + (n === plus ? ' on' : '')} aria-pressed={n === plus} onClick={() => setPlus(n)}>{l}</button>)}</div>
      {list === null && <p className="small">טוען…</p>}
      {list === 'err' && <p className="err" role="alert">הסרטונים לא נטענו. בדקי שיש אינטרנט והיכנסי שוב</p>}
      <div className="rows">
        {rows.map(({ i, to }) => i ? (
          <div key={i.id}>
            <button className="row" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)}>
              <span className="r-thumb" style={{ backgroundImage: thumbUrl(i) ? `url("${thumbUrl(i)}")` : undefined }} />
              <span className="r-text"><b>{clean(i.title)}</b><small>{!plus && sent.includes(i.id) ? ok : <>{i.status === 'published' ? 'כבר בקהילה' : i.publish_at ? `🗓️ יעלה לבד לקהילה ב-${ilLocal(i.publish_at).slice(11)}` : 'מוכן'} · לוחצים לשיתוף לסטטוס</>}</small></span>
            </button>
            {open === i.id && <ShareStatus item={i} onShared={() => setSent(sharedToday())} />}
          </div>
        ) : to === 'teh' ? <a key="teh" className="row" href={`${STUDIO_URL}#daily`}><span className="r-text"><b>פרק תהילים</b><small>{tehillimSent() ? ok : 'הפרק של היום, מוכן לשליחה'}</small></span></a>
          : <Link key={to} className="row" to={'/admin/' + to}><span className="r-text"><b>{pages[to!][0]}</b><small>{sent.includes(to!) ? ok : pages[to!][1]}</small></span></Link>)}
      </div>
      {list && list !== 'err' && !items.length && <p className="small">אין בספרייה סרטונים ליום הזה, ולא תוזמן כלום.</p>}
    </section>
  );
}
