// ניהול ההגרלה (רק מנהלת): פתיחה וסגירה, פרס וכללים, כמה כרטיסים על מה, רשימת המשתתפים, וההגרלה עצמה.
import { useEffect, useState } from 'react';                     // כלים של React
import { Link } from 'react-router-dom';
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { supabase } from '../../lib/supabase';                   // החיבור למסד (עם ההרשאות של המנהלת)
import { ilLocal, ilToIso } from '../../lib/schedule';           // שעון ישראל

interface Entry { id: string; name: string; phone: string; code: string; created_at: string; friends: number; tickets: number }
interface Draw { id: string; name: string; phone: string; tickets: number; total: number; entrants: number; drawn_at: string }
interface S { open: boolean; title: string; prize: string; rules: string; ends_at: string | null; per_signup: number; per_friend: number }
interface Data { settings: S; live: boolean; entries: Entry[]; draws: Draw[] }

export default function RaffleAdmin() { return <StaffOnly admin><Inner /></StaffOnly>; }

const when = (d: string) => new Date(d).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
async function call<T>(fn: string, args?: object): Promise<T> {  // פונקציה במסד → תשובה, או שגיאה בעברית
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(/[א-ת]/.test(error.message) ? error.message : 'אין חיבור כרגע. נסו שוב');
  return data as T;
}

function Inner() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState<string | null>(null);
  const [s, setS] = useState<S | null>(null);                    // ההגדרות בעריכה
  const [busy, setBusy] = useState(false), [saved, setSaved] = useState(false);
  const [ask, setAsk] = useState(false), [win, setWin] = useState<Draw | null>(null); // "בטוח?" ומי זכתה
  const [tick, setTick] = useState(0);
  useEffect(() => { call<Data>('raffle_admin').then((x) => { setD(x); setS((o) => o ?? x.settings); setErr(null); }, (e) => setErr(e.message)); }, [tick]);

  async function save() {
    if (!s) return; setBusy(true); setErr(null); setSaved(false);
    try { await call('raffle_set', { p: { ...s, ends_at: s.ends_at ?? '' } }); setSaved(true); setTick((t) => t + 1); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  async function draw() {
    setBusy(true); setErr(null);
    try { setWin(await call<Draw>('raffle_draw')); setAsk(false); setTick((t) => t + 1); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  async function copyList() {                                      // הרשימה לאקסל (טאבים)
    if (!d) return;
    const rows = ['שם\tטלפון\tנכנסו דרך הקישור\tכרטיסים\tמועד ההרשמה', ...d.entries.map((e) => `${e.name}\t${e.phone}\t${e.friends}\t${e.tickets}\t${when(e.created_at)}`)];
    try { await navigator.clipboard.writeText(rows.join('\n')); setErr(null); } catch { setErr('ההעתקה נחסמה בדפדפן'); }
  }
  const set = (p: Partial<S>) => { setS((o) => (o ? { ...o, ...p } : o)); setSaved(false); };
  const total = d?.entries.reduce((a, e) => a + e.tickets, 0) ?? 0;
  const pub = `${location.origin}${location.pathname}#/raffle`;    // הקישור למסך ההגרלה (לסטטוס של נחמי)

  return (
    <>
      <TopBar title="הגרלה" />
      <main className="page">
        {err && <p className="err" role="alert">{err}</p>}
        {!d || !s ? <p className="note">{err ? '' : 'טוען…'}</p> : <>
          <div className="kpis">
            <div><b>{d.entries.length}</b><span>משתתפים</span></div>
            <div><b>{d.entries.reduce((a, e) => a + e.friends, 0)}</b><span>נכנסו מקישורים</span></div>
            <div><b>{total}</b><span>כרטיסים</span></div>
          </div>
          <p className="note small" role="status">{d.live ? 'ההגרלה פתוחה להרשמה' : 'ההגרלה סגורה. הקהל לא יכול להירשם, וכניסות מקישורים לא נספרות'}</p>
          <p className="note small">הקישור למסך ההגרלה: <span dir="ltr">{pub}</span> · <Link to="/raffle">לראות כמו הקהל</Link></p>

          <h2 className="section-title">הגדרות</h2>
          <label className="field choice"><input type="checkbox" checked={s.open} onChange={(e) => set({ open: e.target.checked })} />פתוחה להרשמה</label>
          <label className="field">כותרת<input value={s.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label className="field">הפרס<input value={s.prize} onChange={(e) => set({ prize: e.target.value })} placeholder="למשל: 1,000 ₪" /></label>
          <label className="field">עד מתי (לא חובה)<input type="datetime-local" value={s.ends_at ? ilLocal(s.ends_at) : ''} onChange={(e) => set({ ends_at: e.target.value ? ilToIso(e.target.value) : null })} /></label>
          <div className="two">
            <label className="field">כרטיסים על הרשמה<input type="number" min={0} max={1000} value={s.per_signup} onChange={(e) => set({ per_signup: Number(e.target.value) })} /></label>
            <label className="field">על כל מי שנרשם דרך הקישור (עם טלפון)<input type="number" min={0} max={1000} value={s.per_friend} onChange={(e) => set({ per_friend: Number(e.target.value) })} /></label>
          </div>
          <label className="field">תקנון<textarea value={s.rules} onChange={(e) => set({ rules: e.target.value })} placeholder="מי יכול להשתתף, מתי ההגרלה, איך מודיעים לזוכה…" /></label>
          <button className="btn wide" disabled={busy} onClick={save}>{busy ? 'רגע…' : saved ? 'נשמר ✓' : 'לשמור'}</button>

          <h2 className="section-title">להגריל</h2>
          {win && <p className="missing" role="status"><b>{win.name}</b> · <span dir="ltr">{win.phone}</span><br />{win.tickets} כרטיסים מתוך {win.total}, {win.entrants} משתתפים</p>}
          {!ask ? <button className="btn wide" disabled={busy || !total} onClick={() => setAsk(true)}>להגריל זוכה</button> : (
            <div className="missing"><p>להגריל עכשיו? ההגרלה נשמרת לתיעוד ואי אפשר לבטל אותה.</p>
              <div className="two"><button className="btn" disabled={busy} onClick={draw}>{busy ? 'רגע…' : 'כן, להגריל'}</button><button className="btn ghost" onClick={() => setAsk(false)}>לא עכשיו</button></div></div>)}
          {!!d.draws.length && <ul className="plain">{d.draws.map((x) => <li key={x.id}>{when(x.drawn_at)} · {x.name} · <span dir="ltr">{x.phone}</span> · {x.tickets}/{x.total}</li>)}</ul>}

          <h2 className="section-title">משתתפים ({d.entries.length})</h2>
          {!!d.entries.length && <button className="btn ghost wide" onClick={copyList}>להעתיק את הרשימה (לאקסל)</button>}
          <ul className="plain">{d.entries.map((e) => <li key={e.id}><b>{e.name}</b> · <span dir="ltr">{e.phone}</span> · {e.friends} נכנסו דרך הקישור · <b>{e.tickets}</b> כרטיסים</li>)}</ul>
        </>}
      </main>
    </>
  );
}
