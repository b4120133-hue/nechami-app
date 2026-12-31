// "מתכון חדש" (נחמי, 17.12): תמונת מנה + המתכון (הדבקה או צילום) → ה-AI מסדר → בתבנית "המתכונים של נחמי" → לפינה ולסטטוס.
import { useEffect, useMemo, useState } from 'react';                      // כלים של React
import { TopBar } from '../../components/TopBar';
import { StaffOnly } from '../../components/StaffOnly';
import { useAuth } from '../../lib/auth';
import { useCached } from '../../lib/cache';
import { getCorners } from '../../lib/api';
import { aiRecipe } from '../../lib/ai';                                  // ה-AI שמסדר
import { recipeCards, type Recipe } from '../../lib/cards';               // הציור בתבנית
import { sameName, saveCards, shareAll, toTrashAll } from '../../lib/cards-save'; // שמירה + החלפת ישן + שיתוף לסטטוס
import { CardPreview } from '../../components/CardPreview';            // לחיצה → בגודל מלא
import { toPlate } from '../../lib/plate';                                 // "להגיש בצלחת"

export default function RecipeNew() { return <StaffOnly><Inner /></StaffOnly>; }
export const RecipeForm = ({ corners }: { corners: string[] }) => <Inner fixed={corners} />; // בתוך "להעלות" (הפינות נבחרו שם)

const DRAFT = 'recipe-draft', DRAFT_CACHE = 'recipe-draft';                // טיוטה: הטקסט בזיכרון הדפדפן, התמונות במגירה (בקשת נחמי 1.1 – יוצאת וחוזרת בלי להתחיל מהתחלה)
type Draft = { src: string; r: Recipe | null; ing: string; steps: string; corner: string; sub: string; at: number }; // מה נשמר
async function putFile(name: string, f: File | null) {                     // תמונה אחת לטיוטה (או מחיקה)
  const c = await caches.open(DRAFT_CACHE); const k = `/draft/${name}`;     // המגירה והמפתח
  if (f) await c.put(k, new Response(f, { headers: { 'Content-Type': f.type, 'X-Name': encodeURIComponent(f.name) } })); else await c.delete(k); // שומרים / מוחקים
}
async function getFile(name: string): Promise<File | null> {               // תמונה מהטיוטה
  const res = await (await caches.open(DRAFT_CACHE)).match(`/draft/${name}`); if (!res) return null; // אין
  return new File([await res.blob()], decodeURIComponent(res.headers.get('X-Name') ?? 'photo.jpg'), { type: res.headers.get('Content-Type') ?? 'image/jpeg' }); // כקובץ
}
function clearDraft() { localStorage.removeItem(DRAFT); caches.delete(DRAFT_CACHE).catch(() => {}); } // מתכון נשמר / מתחילים חדש

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean); // שורה = פריט
const asText = (r: Recipe) => [r.subtitle, 'מצרכים:', ...r.ingredients.map((x) => x.startsWith('#') ? x.slice(1).trim() + ':' : '• ' + x), '', 'הכנה:', ...r.steps.map((s, i) => `${i + 1}. ${s}`), r.tip ? '\nטיפ: ' + r.tip : '', r.meta ?? ''].filter((x) => x !== undefined).join('\n').trim(); // המתכון גם כטקסט (לחיפוש ולהעתקה)

function Inner({ fixed }: { fixed?: string[] }) {                       // fixed = הפינות שנבחרו ב"להעלות"
  const { role } = useAuth();
  const corners = useCached('corners', getCorners);
  const recipeCorners = useMemo(() => { const all = corners.data ?? []; const root = all.find((c) => !c.parent_id && c.title.includes('מתכונ')); return all.filter((c) => c.id === root?.id || c.parent_id === root?.id); }, [corners.data]);
  const [photo, setPhoto] = useState<File | null>(null);                  // תמונת המנה
  const [src, setSrc] = useState('');                                      // המתכון כפי שהודבק
  const [shots, setShots] = useState<File[]>([]);                          // צילומי מתכון (לא חובה)
  const [r, setR] = useState<Recipe | null>(null);                         // אחרי הסידור (אפשר לתקן)
  const [ing, setIng] = useState(''), [steps, setSteps] = useState('');    // המצרכים והשלבים כטקסט לעריכה
  const [corner, setCorner] = useState('');
  const rootId = recipeCorners.find((c) => !c.parent_id)?.id ?? '';        // פינת "מתכונים" הראשית
  const subs = recipeCorners.filter((c) => c.parent_id);                   // תתי-הפינות (בשרי, חלבי, פרווה…)
  const [sub, setSub] = useState('');                                      // נבחרה ב"להעלות" הפינה הראשית → לאיזו תת-פינה (בקשת נחמי 31.12)
  const askSub = !!fixed?.includes(rootId) && subs.length > 0;             // לשאול רק כשנבחרה "מתכונים" הכללית
  // בלי ברירת מחדל לקטגוריה: נחמי בוחרת בכל מתכון לאיזו קטגוריה הוא עולה (בקשתה 1.1)
  const [cards, setCards] = useState<HTMLCanvasElement[]>([]), [fit, setFit] = useState(true);
  const [busy, setBusy] = useState<string | null>(null), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : ''), [photo]);
  const [orig, setOrig] = useState<File | null>(null);                    // התמונה המקורית (אם עברנו לצלחת – אפשר לחזור)
  const [plate, setPlate] = useState<File | null>(null);                   // הצלחת שיצאה, מחכה ל"להשתמש"
  const [plateBusy, setPlateBusy] = useState(false), [plateErr, setPlateErr] = useState(''); // מצב הצלחת
  const plateUrl = useMemo(() => (plate ? URL.createObjectURL(plate) : ''), [plate]); // תצוגה של הצלחת
  const [inset, setInset] = useState<File | null>(null);                   // הצלחת בקטן בפינה של התמונה המקורית
  const insetUrl = useMemo(() => (inset ? URL.createObjectURL(inset) : ''), [inset]); // לציור
  const [note, setNote] = useState('');                                    // "יש תיקון?" – מה לשנות במתכון
  const [restored, setRestored] = useState(false);                         // המשכנו טיוטה שנשמרה
  const [ready, setReady] = useState(false);                               // הטיוטה נטענה (לפני כן לא שומרים מעליה)
  useEffect(() => {                                                        // פעם אחת: יש טיוטה מהפעם הקודמת?
    (async () => {
      try {
        const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Draft | null; // הטקסט
        if (d && Date.now() - d.at < 3 * 864e5 && (d.src || d.r)) {        // עד 3 ימים אחורה
          setSrc(d.src); setR(d.r); setIng(d.ing); setSteps(d.steps); setCorner(d.corner); setSub(d.sub); // הטקסט והבחירות
          const [p, o, i] = await Promise.all([getFile('photo'), getFile('orig'), getFile('inset')]); setPhoto(p); setOrig(o); setInset(i); // התמונות
          setRestored(true);                                                // מראים "המשכנו"
        }
      } catch { /* טיוטה פגומה – מתחילים נקי */ }
      setReady(true);
    })();
  }, []);
  function pick(f: File | null) { setPhoto(f); setOrig(null); setPlate(null); setInset(null); setPlateErr(''); } // תמונה חדשה – מתחילים מחדש
  async function makePlate() {                                             // ✨ להגיש בצלחת
    const base = orig ?? photo; if (!base) return;                          // תמיד מהתמונה המקורית
    setPlateBusy(true); setPlateErr(''); setPlate(null);                   // מתחילים
    const about = full?.title ? [full.title, full.subtitle, full.ingredients.filter((x) => !x.startsWith('#')).join(', ')].filter(Boolean).join('. ') : ''; // שם המנה + המצרכים מהמתכון (אם כבר סודר)
    try { setPlate(await toPlate(base, about)); } catch (e) { setPlateErr((e as Error).message); } // התוצאה / הודעה
    setPlateBusy(false);                                                   // סיימנו
  }

  async function sort() {                                                  // ✨ ה-AI מסדר
    if (!src.trim() && !shots.length) { setMsg({ ok: false, t: 'מדביקים את המתכון או מצלמים אותו' }); return; }
    setBusy('ה-AI מסדר את המתכון…'); setMsg(null);
    try { const x = await aiRecipe(src, shots); setR(x); setIng(x.ingredients.join('\n')); setSteps(x.steps.join('\n')); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }
  const full = useMemo<Recipe | null>(() => (r ? { ...r, ingredients: lines(ing), steps: lines(steps) } : null), [r, ing, steps]); // מה שבאמת יצויר
  async function fix() {                                                   // "יש תיקון?" – ה-AI מתקן לפי ההערה, השאר נשאר
    if (!full || !note.trim()) return;                                     // אין מה לתקן
    setBusy('מתקן…'); setMsg(null);
    try {
      const x = await aiRecipe(`שם המנה: ${full.title}\n${asText(full)}\n\nתיקון שנחמי ביקשה – לבצע בדיוק, ולא לשנות שום דבר אחר:\n${note.trim()}`, []); // המתכון הנוכחי + ההערה
      setR(x); setIng(x.ingredients.join('\n')); setSteps(x.steps.join('\n')); setNote(''); setMsg({ ok: true, t: 'תוקן ✓ בודקים בכרטיס למטה' }); // מעדכנים
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }
  useEffect(() => {                                                        // שומרים טיוטה תוך כדי (חצי שנייה אחרי כל שינוי)
    if (!ready) return;                                                    // עוד לא נטענה הקודמת
    const t = setTimeout(() => {
      if (!src && !r && !photo) return;                                    // אין עוד כלום
      localStorage.setItem(DRAFT, JSON.stringify({ src, r, ing, steps, corner, sub, at: Date.now() } satisfies Draft)); // הטקסט
      Promise.all([putFile('photo', photo), putFile('orig', orig), putFile('inset', inset)]).catch(() => {}); // התמונות
    }, 500);
    return () => clearTimeout(t);
  }, [ready, src, r, ing, steps, corner, sub, photo, orig, inset]);
  function fresh() { clearDraft(); setSrc(''); setR(null); setIng(''); setSteps(''); setShots([]); pick(null); setNote(''); setRestored(false); setMsg(null); setSub(''); setCorner(''); } // להתחיל מתכון חדש

  useEffect(() => {                                                        // תצוגה מקדימה – מתעדכנת אחרי כל תיקון
    if (!full || !photoUrl || !full.title) { setCards([]); return; }
    let alive = true; const t = setTimeout(() => { recipeCards(photoUrl, full, insetUrl || undefined).then((x) => { if (alive) { setCards(x.cards); setFit(x.ok); } }).catch((e) => alive && setMsg({ ok: false, t: (e as Error).message })); }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [full, photoUrl, insetUrl]);

  const [dup, setDup] = useState<{ publish: boolean; ids: string[]; where: string } | null>(null); // כבר יש מתכון בשם הזה – מחכים ל"להחליף"
  async function save(publish: boolean, replace = false) {
    const targets = fixed ? fixed.map((id) => (id === rootId && sub ? sub : id)) : (corner ? [corner] : []); // לאן שומרים (הראשית → התת-פינה שנבחרה)
    if (!full || !cards.length || !targets.length) { setMsg({ ok: false, t: 'צריך תמונה, מתכון מסודר ופינה' }); return; }
    setBusy('שומר…'); setMsg(null); setDup(null);
    try {
      const old = (await Promise.all(targets.map((c) => sameName(full.title, c)))).flat(); // מה כבר קיים בשם הזה
      if (old.length && !replace) {                                         // קודם מראים שיש כזה – לא מחליפים בלי לחיצה
        const pub = old.some((x) => x.status === 'published');              // איפה הוא עכשיו
        setDup({ publish, ids: old.map((x) => x.id), where: pub ? 'בקהילה' : 'בספרייה' }); setBusy(null); return;
      }
      if (old.length && role === 'admin') await toTrashAll(old.map((x) => x.id)); // הישן → לזבל (אפשר להחזיר), נשאר רק האחרון
      let t = ''; for (const c of targets) t = await saveCards(cards, { title: full.title, corner: c, body: asText(full), publish, admin: role === 'admin' }); setMsg({ ok: true, t }); // לכל פינה
      clearDraft(); setRestored(false);                                     // נשמר – הטיוטה כבר לא צריכה
    }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
    setBusy(null);
  }
  const set = (k: keyof Recipe) => (e: { target: { value: string } }) => setR((x) => (x ? { ...x, [k]: e.target.value } : x)); // תיקון שדה

  return (
    <>
      {!fixed && <TopBar title="מתכון חדש" />}
      <main className={fixed ? undefined : 'page'}>
        {restored && <p className="pill ok" role="status">המשכנו מאיפה שעצרת ✓ <button type="button" className="btn ghost" style={{ marginInlineStart: 8 }} onClick={fresh}>להתחיל מתכון חדש</button></p>}
        <p className="note">מעלים תמונה של המנה ומדביקים את המתכון (או מצלמים אותו). ה-AI מסדר אותו בתבנית של המתכונים, ואפשר לתקן כל מילה לפני שמפרסמים.</p>
        <label className="btn wide">{photo ? 'להחליף את תמונת המנה' : 'תמונת המנה'}
          <input className="sr-only" type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
        {photo && <p className="note small">✓ {orig ? 'התמונה בצלחת' : photo.name}</p>}
        <label className="field" style={{ marginTop: 14 }}>המתכון (להדביק כאן)<textarea value={src} onChange={(e) => setSrc(e.target.value)} placeholder="מצרכים, אופן הכנה, טיפ…" /></label>
        <label className="btn ghost wide">{shots.length ? `${shots.length} צילומי מתכון ✓` : 'או: צילום של המתכון'}
          <input className="sr-only" type="file" accept="image/*" multiple onChange={(e) => setShots([...(e.target.files ?? [])].slice(0, 6))} /></label>
        <button className="btn wide" style={{ marginTop: 12 }} disabled={!!busy} onClick={sort}>לסדר בתבנית</button>
        {busy && !cards.length && <p className="note" role="status">{busy}</p>}{/* "ה-AI מסדר…" */}
        {msg && !cards.length && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}{/* לפני שיש תצוגה – ההודעה כאן למעלה */}
        {/* הצלחת אחרי "לסדר בתבנית" (בקשת המפעיל 29.12): קודם מסדרים, ואז הצלחת יוצאת נאמנה למתכון */}
        {photo && !plate && <button className="btn ghost wide" style={{ marginTop: 12 }} disabled={plateBusy} onClick={makePlate}>{plateBusy ? 'מגישים בצלחת… (כמה שניות)' : orig ? '🍽️ לנסות צלחת אחרת' : '🍽️ להגיש בצלחת (האוכל עובר לצלחת יפה)'}</button>}
        {photo && !plate && !full?.title && <p className="note small">טיפ: קודם "לסדר בתבנית" ואז הצלחת – כך היא יוצאת נאמנה לאוכל</p>}{/* בלי שם ומצרכים המנוע מנחש */}
        {plateErr && <p className="err" role="alert">{plateErr}</p>}
        {plate && <div style={{ marginTop: 10 }}>{/* הצלחת שיצאה – בוחרים אם להשתמש */}
          <img src={plateUrl} alt="המנה בצלחת" style={{ width: '100%', borderRadius: 12 }} />
          <div className="two">
            <button className="btn" onClick={() => { setOrig(orig ?? photo); setPhoto(plate); setPlate(null); }}>להשתמש בתמונה הזאת</button>
            <button className="btn ghost" onClick={() => setPlate(null)}>לא, להשאיר כמו שהיה</button>
          </div>
          <button className="btn ghost wide" onClick={() => { setInset(plate); setPlate(null); }}>🍽️ בקטן בפינה של התמונה (התמונה שלי נשארת)</button>{/* בקשת נחמי 1.1 */}
          </div>}
        {inset && !plate && <button className="btn ghost wide" onClick={() => setInset(null)}>להוריד את הצלחת הקטנה מהפינה</button>}
        {orig && !plate && <button className="btn ghost wide" onClick={() => { setPhoto(orig); setOrig(null); }}>לחזור לתמונה המקורית</button>}

        {r && <>
          <h2 style={{ marginTop: 20 }}>בודקים ומתקנים</h2>
          <label className="field">שם המנה<input value={r.title} onChange={set('title')} maxLength={40} /></label>
          <label className="field">שורה מתחת לשם (לא חובה)<input value={r.subtitle ?? ''} onChange={set('subtitle')} maxLength={60} /></label>
          <label className="field">מצרכים – שורה לכל מצרך (כותרת קבוצה מתחילה ב-#)<textarea value={ing} onChange={(e) => setIng(e.target.value)} /></label>
          <label className="field">אופן ההכנה – שורה לכל שלב<textarea value={steps} onChange={(e) => setSteps(e.target.value)} /></label>
          <label className="field">טיפ (לא חובה)<input value={r.tip ?? ''} onChange={set('tip')} /></label>
          <label className="field">זמן · קושי · כמות (לא חובה, נשמר בטקסט בלבד)<input value={r.meta ?? ''} onChange={set('meta')} placeholder="30 דק' · קל · 6 מנות" /></label>
          {!photo && <p className="err" role="alert">חסרה תמונה של המנה</p>}
          {!!cards.length && <>
            {!fit && <p className="err" role="alert">המתכון ארוך מדי לסטטוס אחד. מקצרים קצת את הניסוח (הסוף נחתך)</p>}
            <CardPreview cards={cards} />
            <label className="field">יש תיקון? כותבים מה לשנות (או מתקנים ישר בשדות למעלה)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: להוסיף כף סוכר לרוטב, ולקצר את שלב 3" /></label>
            {note.trim() && <button className="btn ghost wide" disabled={!!busy} onClick={fix}>לתקן</button>}
            {askSub && <label className="field">לאיזו קטגוריה לעלות?{/* נכנס לתת-הפינה; ב"חדש" הוא מופיע 24 שעות בכל מקרה */}
              <select value={sub} onChange={(e) => setSub(e.target.value)}>
                <option value="">רק "מתכונים" (בלי סוג)</option>
                {subs.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select></label>}
            {!fixed && <label className="field">לאיזו קטגוריה לעלות?
              <select value={corner} onChange={(e) => setCorner(e.target.value)}>
                <option value="">בוחרים קטגוריה…</option>
                {recipeCorners.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.title}</option>)}
              </select></label>}
            <div className="two">
              <button className="btn" disabled={!!busy} onClick={() => save(true)}>{role === 'admin' ? 'לפרסם בקהילה' : 'לשלוח לנחמי'}</button>
              {role === 'admin' && <button className="btn ghost" disabled={!!busy} onClick={() => save(false)}>לשמור בספרייה</button>}
            </div>
            {dup && <div className="err" role="alert">{/* יש כבר מתכון בשם הזה – מראים ושואלים */}
              <p>כבר יש מתכון בשם "{full?.title}" {dup.where}.{role === 'admin' ? ' להחליף אותו בזה החדש? (הישן עובר לזבל, ואפשר להחזיר אותו מהספרייה)' : ' משנים קצת את השם, או מבקשים מנחמי להחליף.'}</p>
              {role === 'admin' && <div className="two"><button className="btn" onClick={() => save(dup.publish, true)}>כן, להחליף</button><button className="btn ghost" onClick={() => setDup(null)}>ביטול</button></div>}
            </div>}
            {busy && <p className="note" role="status">{busy}</p>}{/* "שומר…" ליד הכפתורים */}
            {msg && <p className={msg.ok ? 'pill ok' : 'err'} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}{/* הצליח / לא הצליח – ממש מתחת לכפתור שנלחץ */}
            <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={() => shareAll(cards, full?.title ?? 'מתכון')}>{cards.length > 1 ? `לסטטוס / לטלפון (כל ${cards.length} הדפים)` : 'לסטטוס / לטלפון'}</button>{/* חלון השיתוף: וואטסאפ ← הסטטוס שלי, או שמירה */}
          </>}
        </>}
      </main>
    </>
  );
}
