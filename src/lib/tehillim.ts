// דפי התהילים היומיים, בתוך "היום שלי": אותן הגדרות שנחמי בחרה בסטודיו (פרק, עיצוב, גופן, ניקוד), מהמסד (studio_tasks).
// הציור מועתק מהסטודיו של יודי (tehRows / tehPages), עם שינוי אחד שנחמי ביקשה: פרק לא ארוך נכנס בדף אחד.
import { supabase } from './supabase';                           // המשימות של הסטודיו במסד
import { SUPABASE_URL } from '../config';                         // לקובץ העיצוב בתיקיית pool

export interface Teh { id: string; kind: 'chapter'; start: number; startDate?: string | null; endDate?: string | null; days: number[]; offset?: number; theme?: string; font?: string;
  nikud?: boolean; nums?: boolean; shem?: string; maxSize?: number; top?: number; bottom?: number; color?: string | null; footer?: string; title?: string; sent?: string; u?: number; [k: string]: unknown }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // תאריך בטלפון
export const todayYmd = () => ymd(new Date());
export function gem(n: number): string {                          // מספר → אותיות (קז, קח…)
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], hund = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = hund[Math.floor(n / 100)] || ''; const r = n % 100;
  s += r === 15 ? 'טו' : r === 16 ? 'טז' : tens[Math.floor(r / 10)] + ones[r % 10];
  return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
}

export async function loadTeh(): Promise<Teh | null> {            // משימת התהילים (אם הוגדרה בסטודיו)
  const { data, error } = await supabase.from('studio_tasks').select('id,data,gone').eq('data->>kind', 'chapter').is('gone', null).limit(5); // רק משימת התהילים (בלי להוריד את כל השאר)
  if (error) throw new Error('ההגדרות של התהילים לא נטענו');
  const row = (data ?? []).find((r) => (r.data as Teh)?.kind === 'chapter');
  return row ? { ...(row.data as Teh), id: row.id } : null;
}
export async function markTehSent(t: Teh): Promise<void> {        // "נשלח היום" – כמו שהסטודיו רושם, כדי שגם שם יופיע ✓
  const data = { ...t, sent: todayYmd(), u: Date.now() };
  const { error } = await supabase.from('studio_tasks').update({ data, u: data.u }).eq('id', t.id);
  if (error) throw new Error('לא נשמר שהפרק נשלח');
}

function count(t: Teh, d: Date): { cnt: number; today: boolean } | null { // מספר היום בסדרה (רק בימים שנבחרו)
  const s = new Date((t.startDate || ymd(new Date())) + 'T00:00:00'), e = new Date(ymd(d) + 'T00:00:00');
  if (e < s || (t.endDate && ymd(d) > t.endDate)) return null;
  let cnt = 0; for (const x = new Date(s); x <= e; x.setDate(x.getDate() + 1)) if (t.days[x.getDay()]) cnt++;
  return { cnt, today: !!t.days[e.getDay()] };
}
const chapterFor = (t: Teh, d: Date) => { const c = count(t, d); if (!c) return null; const k = c.today ? c.cnt - 1 : c.cnt; return { skip: !c.today, ch: ((t.start - 1 + k + (t.offset || 0)) % 150 + 150) % 150 + 1 }; };
const inRange = (t: Teh, d: Date) => { const x = ymd(d); return (!t.startDate || x >= t.startDate) && (!t.endDate || x <= t.endDate); };

export function todaysChapters(t: Teh, now = new Date()): number[] { // אילו פרקים היום (ביום שישי – גם של שבת)
  if (now.getDay() === 6) return [];                              // בשבת לא מעלים
  const a = chapterFor(t, now), tomorrow = new Date(now.getTime() + 864e5);
  const shab = now.getDay() === 5 && !!t.days[6] && inRange(t, tomorrow);
  const out = a && !a.skip ? [a.ch] : [];
  if (shab) { const b = chapterFor(t, tomorrow); if (b) out.push(b.ch); }
  return out;
}

function clean(t: Teh, s: string): string {                       // הטקסט מספריא → נקי, עם ה׳ במקום השם (כמו בסטודיו)
  s = String(s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;|&thinsp;|&#160;/g, ' ').replace(/&[a-z]+;/g, ' ');
  s = s.replace(/[\u0591-\u05AF\u05BD\u05C0\u05C3]/g, '') /* רק טעמים, מתג, פסק וסוף פסוק – הניקוד נשאר */.replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
  if (t.shem === 'short') s = s.split(' ').map((ww) => ww.split('־').map((w) => {
    const base = w.replace(/[ְ-ׇ]/g, ''), i = base.indexOf('יהוה');
    if (i >= 0 && base.length - i <= 5 && i <= 2) { let pre = '', seen = 0; for (const ch of w) { if (seen >= i) break; pre += ch; if (!/[ְ-ׇ]/.test(ch)) seen++; } return pre.replace(/[ְ-ׇ]+$/, '') + 'ה׳' + base.slice(i + 4); }
    return w;
  }).join('־')).join(' ');
  if (t.nikud === false) s = s.replace(/[ְ-ׇּׁׂׅׄ]/g, '');
  return s;
}
async function verses(t: Teh, n: number): Promise<string[]> {     // הפסוקים (נשמרים בטלפון – אותו זיכרון כמו הסטודיו)
  let raw: string[] | null = null; try { raw = JSON.parse(localStorage.getItem('teh:' + n) || 'null'); } catch { /* אין */ }
  if (!raw) {
    const r = await fetch(`https://www.sefaria.org/api/texts/Psalms.${n}?context=0&commentary=0&pad=0`), j = await r.json(); raw = j.he;
    if (!Array.isArray(raw) || !raw.length) throw new Error('הפרק לא ירד');
    try { localStorage.setItem('teh:' + n, JSON.stringify(raw)); } catch { /* מלא */ }
  }
  return raw.map((v) => clean(t, v));
}

type Theme = { bg: [string, string]; ink: string; acc: string; frame: string; rows?: boolean };
const THEMES: Record<string, Theme> = { rows: { bg: ['#fdf8ec', '#f4e9cf'], ink: '#2a1a3a', acc: '#4b1d6e', frame: '#c9a24a', rows: true }, lilac: { bg: ['#f8f2fd', '#e4d6f3'], ink: '#2a1a3a', acc: '#6a3a9a', frame: '#c9a24a', rows: true },
  parch: { bg: ['#f6ecd2', '#e9d6a8'], ink: '#3a2410', acc: '#9a6a1c', frame: '#b8862b' }, plum: { bg: ['#2a0f45', '#140726'], ink: '#fff6e0', acc: '#e8c468', frame: '#e8c468' },
  white: { bg: ['#ffffff', '#f3efe7'], ink: '#1d1d1d', acc: '#5b2a86', frame: '#5b2a86' }, night: { bg: ['#0e1f3d', '#071024'], ink: '#eaf1ff', acc: '#9cc4ff', frame: '#9cc4ff' },
  rose: { bg: ['#fff1f4', '#ffd9e2'], ink: '#4a1f2b', acc: '#c2456b', frame: '#c2456b' }, green: { bg: ['#eef7ec', '#d3ebcd'], ink: '#1f3a1a', acc: '#3f7f34', frame: '#3f7f34' } };
const FONTS: Record<string, [string, string, string]> = { frank: ['Frank Ruhl Libre', '700', 'Frank+Ruhl+Libre:wght@700'], david: ['David Libre', '700', 'David+Libre:wght@700'], noto: ['Noto Serif Hebrew', '600', 'Noto+Serif+Hebrew:wght@600;700'], heebo: ['Heebo', '500', 'Heebo:wght@500;700'] };
const W = 1080, H = 1920;

async function fontReady(F: [string, string, string]) {          // הגופן שנבחר (נטען פעם אחת)
  if (!document.querySelector(`link[data-teh="${F[0]}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${F[2]}&display=swap`; l.dataset.teh = F[0]; document.head.appendChild(l); }
  try { await document.fonts.load(`${F[1]} 40px "${F[0]}"`, 'אבג'); await document.fonts.load(`700 40px "${F[0]}"`, 'אבג'); await document.fonts.load('700 40px "Heebo"', 'אבג'); } catch { /* ממשיכים עם גופן גיבוי */ }
}
function img(src: string): Promise<HTMLImageElement | null> { return new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
const rr = (x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };

async function rowsPages(t: Teh, n: number, vs: string[], th: Theme, F: [string, string, string], logo: HTMLImageElement | null): Promise<HTMLCanvasElement[]> { // "פסוק בשורה"
  const TOP = 300, BOT = H - 300, XR = W - 96, XL = 96, BW = 92, GAP = 22, TX = XR - BW - GAP, TW = TX - XL, m = document.createElement('canvas').getContext('2d')!;
  const font = (sz: number) => `${F[1]} ${sz}px "${F[0]}", "Frank Ruhl Libre", serif`;
  const wrap = (v: string, sz: number) => { m.font = font(sz); const out: string[] = []; let cur = ''; v.split(' ').filter(Boolean).forEach((w) => { const tt = cur ? cur + ' ' + w : w; if (cur && m.measureText(tt).width > TW) { out.push(cur); cur = w; } else cur = tt; }); if (cur) out.push(cur); return out; };
  const measure = (sz: number, tight: number) => vs.map((v) => { const ls = wrap(String(v).trim().replace(/[:׃]*$/, '') + ':', sz), lh = sz * (1.5 - tight * 0.2); return { ls, lh, h: Math.max(ls.length * lh, BW * (0.62 - tight * 0.12)) + sz * (0.55 - tight * 0.3) }; });
  const fits = (R: { h: number }[]) => R.reduce((a, r) => a + r.h, 0) <= BOT - TOP;
  let sz = Math.min(t.maxSize || 64, 64), R = measure(sz, 0);
  for (; sz >= 40; sz -= 2) { R = measure(sz, 0); if (fits(R)) break; }       // כמו בסטודיו
  if (!fits(R)) {                                                  // לא נכנס → קודם צפוף יותר (פחות רווח), ורק אחר כך אות קטנה יותר – עד 34
    for (sz = 44; sz >= 34; sz -= 2) { R = measure(sz, 1); if (fits(R)) break; }
    if (!fits(R)) {                                                // פרק ארוך באמת → כמה שפחות דפים (בקשת נחמי 16.12), באות הכי גדולה שעדיין נותנת את המספר הזה
      const count = (X: { h: number }[]) => { let n2 = 1, hh = 0; X.forEach((r) => { if (hh && hh + r.h > BOT - TOP) { n2++; hh = 0; } hh += r.h; }); return n2; }; // כמה דפים יוצאים
      const opts = [46, 44, 42, 40, 38, 36].map((z) => { const X = measure(z, 1); return { z, X, n: count(X) }; }); // מהגדול לקטן
      const best = Math.min(...opts.map((o) => o.n)), pick = opts.find((o) => o.n === best)!; // הכי מעט דפים, ובהם – האות הגדולה ביותר
      sz = pick.z; R = pick.X;
    }
  }
  const pages: number[][] = []; let cur: number[] = [], hh = 0; R.forEach((r, i) => { if (cur.length && hh + r.h > BOT - TOP) { pages.push(cur); cur = []; hh = 0; } cur.push(i); hh += r.h; }); if (cur.length) pages.push(cur);
  const nP = pages.length, num = (i: number) => gem(i + 1);
  return pages.map((idx, p) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = th.frame; x.lineWidth = 5; x.strokeRect(34, 34, W - 68, H - 68); x.lineWidth = 2; x.strokeRect(50, 50, W - 100, H - 100);
    x.fillStyle = th.frame; [[50, 50], [W - 50, 50], [50, H - 50], [W - 50, H - 50]].forEach(([a, b]) => { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.fillRect(-11, -11, 22, 22); x.restore(); });
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = th.acc; x.font = `700 76px "${F[0]}", serif`; x.fillText('תְּהִלִּים • פֶּרֶק ' + gem(n), W / 2, 170);
    x.fillStyle = '#7a6a8a'; x.font = '500 34px "Heebo", sans-serif'; x.fillText(`פסוקים ${num(idx[0])}–${num(idx[idx.length - 1])}`, W / 2, 222);
    x.strokeStyle = th.frame; x.lineWidth = 2; x.beginPath(); x.moveTo(W / 2 - 300, 252); x.lineTo(W / 2 + 300, 252); x.stroke();
    let y = TOP + (nP === 1 ? Math.max(0, ((BOT - TOP) - idx.reduce((a, i) => a + R[i].h, 0)) / 2) : 0);
    idx.forEach((i, k) => {
      const r = R[i], bh = Math.round(sz * 1.05), by = y + sz * 0.28;
      rr(x, XR - BW, by, BW, bh, 12); x.fillStyle = th.acc; x.fill(); x.lineWidth = 3; x.strokeStyle = th.frame; x.stroke();
      x.fillStyle = '#fff6e0'; x.textAlign = 'center'; x.font = `700 ${Math.round(sz * 0.66)}px "${F[0]}", serif`; x.fillText(num(i).replace(/[״׳]/g, ''), XR - BW / 2, by + bh * 0.72);
      x.fillStyle = t.color || th.ink; x.textAlign = 'right'; x.font = font(sz); r.ls.forEach((ln, j) => x.fillText(ln, TX, y + sz * 1.05 + j * r.lh));
      y += r.h; if (k < idx.length - 1) { x.strokeStyle = 'rgba(201,162,74,.45)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(XL, y - sz * 0.2); x.lineTo(XR, y - sz * 0.2); x.stroke(); }
    });
    x.textAlign = 'center'; if (logo?.width) { const lh2 = 120, lw = lh2 * logo.width / logo.height; x.drawImage(logo, W / 2 - lw / 2, H - 262, lw, lh2); } // הלוגו המקורי, שלם
    x.fillStyle = '#5a4a6a'; x.font = '600 32px "Heebo", sans-serif'; x.fillText(t.footer || 'הקהילה של נחמי • תהילים יומי', W / 2, H - 112);
    if (nP > 1) { const pt = `עמוד ${p + 1} מתוך ${nP}`; x.font = '700 28px "Heebo", sans-serif'; const pw = x.measureText(pt).width + 44; rr(x, W / 2 - pw / 2, H - 96, pw, 44, 22); x.fillStyle = th.acc; x.fill(); x.fillStyle = '#fff6e0'; x.fillText(pt, W / 2, H - 64); }
    return c;
  });
}

async function plainPages(t: Teh, n: number, vs: string[], th: Theme, F: [string, string, string], logo: HTMLImageElement | null, bg: HTMLImageElement | null): Promise<HTMLCanvasElement[]> { // טקסט רציף
  const X0 = 80, X1 = W - 80, top = t.top ?? 300, bot = H - (t.bottom ?? 230), maxSize = t.maxSize || 58, m = document.createElement('canvas').getContext('2d')!;
  type Wd = { t: string; num?: boolean; w: number };
  const layout = (sz: number) => { m.font = `${F[1]} ${sz}px "${F[0]}", "Frank Ruhl Libre", serif`; const lh = sz * 1.62, words: Omit<Wd, 'w'>[] = [];
    vs.forEach((v, i) => { if (t.nums !== false) words.push({ t: '(' + gem(i + 1).replace(/[״׳]/g, '') + ')', num: true }); v.split(' ').filter(Boolean).forEach((w) => words.push({ t: w })); });
    const lines: Wd[][] = []; let cur: Wd[] = [], wcur = 0; const sp = m.measureText(' ').width;
    words.forEach((w) => { const ww = m.measureText(w.t).width; if (cur.length && wcur + sp + ww > X1 - X0) { lines.push(cur); cur = []; wcur = 0; } cur.push({ ...w, w: ww }); wcur += (cur.length > 1 ? sp : 0) + ww; });
    if (cur.length) lines.push(cur); return { lines, lh, sz, sp }; };
  let L = layout(maxSize), fits = false;
  for (let sz = maxSize; sz >= 36; sz -= 2) { L = layout(sz); if (L.lines.length * L.lh <= bot - top) { fits = true; break; } } // פרק לא ארוך → דף אחד
  if (!fits) L = layout(Math.max(46, Math.round(maxSize * 0.86)));
  const per = Math.max(1, Math.floor((bot - top) / L.lh)), nP = Math.ceil(L.lines.length / per), out: HTMLCanvasElement[] = [];
  for (let p = 0; p < nP; p++) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
    if (bg) { const s = Math.max(W / bg.width, H / bg.height); x.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s); }
    else { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.strokeStyle = th.frame; x.globalAlpha = 0.55; x.lineWidth = 4; x.strokeRect(36, 36, W - 72, H - 72); x.lineWidth = 1.5; x.strokeRect(50, 50, W - 100, H - 100); x.globalAlpha = 1; }
    let ink = t.color || th.ink, acc = th.acc;
    if (bg) { const d = x.getImageData(80, top, W - 160, Math.max(10, bot - top)).data; let sum = 0, k = 0; for (let i = 0; i < d.length; i += 4 * 97) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; k++; }
      if (sum / Math.max(1, k) < 140) { ink = t.color || '#ffffff'; acc = '#f4d98a'; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 8; } else { ink = t.color || '#1d1206'; acc = '#7a4a10'; x.shadowColor = 'rgba(255,255,255,.6)'; x.shadowBlur = 6; } }
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = acc; x.font = `700 46px "${F[0]}", serif`; x.fillText(t.title || 'תהילים', W / 2, top - 170);
    x.fillStyle = ink; x.font = `700 96px "${F[0]}", serif`; x.fillText('פרק ' + gem(n), W / 2, top - 62);
    if (nP > 1) { x.fillStyle = acc; x.font = '600 34px "Heebo", sans-serif'; x.fillText(`עמוד ${p + 1} מתוך ${nP}`, W / 2, top - 16); }
    x.textAlign = 'right'; let y = top + L.lh * 0.8; if (nP === 1) y += Math.max(0, ((bot - top) - L.lines.length * L.lh) / 2.4);
    L.lines.slice(p * per, (p + 1) * per).forEach((ln, li) => {
      const last = p * per + li === L.lines.length - 1, total = ln.reduce((a, w) => a + w.w, 0), gaps = ln.length - 1;
      const sp = !last && gaps > 0 ? Math.min(L.sp * 3, (X1 - X0 - total) / gaps) : L.sp; let xx = X1;
      ln.forEach((w) => { x.font = `${w.num ? '700' : F[1]} ${w.num ? Math.round(L.sz * 0.72) : L.sz}px "${F[0]}", serif`; x.fillStyle = w.num ? acc : ink; x.fillText(w.t, xx, y); xx -= w.w + sp; });
      y += L.lh;
    });
    x.textAlign = 'center'; x.fillStyle = acc; x.font = '700 38px "Heebo", sans-serif'; if (t.footer) x.fillText(t.footer, W / 2, H - (t.bottom ?? 230) + 120);
    if (logo?.width) { const lh = 110, lw = lh * logo.width / logo.height; x.drawImage(logo, W / 2 - lw / 2, H - (t.bottom ?? 230) + 140, lw, lh); }
    out.push(c);
  }
  return out;
}

export async function tehPages(t: Teh, n: number, logoUrl: string): Promise<HTMLCanvasElement[]> { // הדפים של פרק אחד
  let theme = t.theme || 'parch';
  try { const r = await fetch(`${SUPABASE_URL}/storage/v1/object/public/pool/${t.id}/layout.json?v=${Math.floor(Date.now() / 60e3)}`, { cache: 'no-store' }); // עיצוב ש-Claude הכין לה (אם יש)
    if (r.ok) { const lj = await r.json(); if (lj.theme && THEMES[lj.theme] && (!t.themeSet || (lj.force && t.forcedTheme !== lj.theme))) theme = lj.theme; } } catch { /* בלי */ }
  const th = THEMES[theme] || THEMES.parch, F = FONTS[t.font || 'frank'] || FONTS.frank;
  const [vs, logo] = await Promise.all([verses(t, n), img(logoUrl), fontReady(F)]);
  if (th.rows) return rowsPages(t, n, vs, th, F, logo);
  const bg = await img(`${SUPABASE_URL}/storage/v1/object/public/pool/${t.id}/style.jpg`);
  return plainPages(t, n, vs, th, F, logo, bg);
}
