// כרטיסי סטטוס שנחמי מכינה לבד באפליקציה (בקשת 17.12): מתכון בתבנית "המתכונים של נחמי", ומחמאה מהקהילה.
// הציור נעשה בטלפון, על קנבס 1080×1920 – בלי שרת ובלי עלות. המתכון משחזר את design-system/templates/recipes-v1/template.html.
export const W = 1080, H = 1920;                                           // גודל סטטוס בוואטסאפ
const BASE = import.meta.env.BASE_URL;                                     // שורש האתר (/nechami-app/)
type Ctx = CanvasRenderingContext2D;

let fontsP: Promise<void> | null = null;                                   // הגופנים נטענים פעם אחת
export function brandFonts(): Promise<void> {                              // Suez One לכותרות, Frank Ruhl לגוף, Assistant לתוויות (כמו בתבנית)
  fontsP ??= Promise.all(([['NSuez', 'SuezOne-Regular.ttf', '400'], ['NFrank', 'FrankRuhlLibre.ttf', '300 900'], ['NAssist', 'Assistant.ttf', '200 800']] as const)
    .map(async ([fam, file, weight]) => { const f = new FontFace(fam, `url(${BASE}fonts/${file})`, { weight }); await f.load(); document.fonts.add(f); }))
    .then(() => undefined).catch((e) => { fontsP = null; throw e; });       // נכשל → ננסה שוב בפעם הבאה
  return fontsP;
}

export function loadImg(src: string): Promise<HTMLImageElement> {         // טעינת תמונה (קובץ מהטלפון או הלוגו)
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('לא הצלחנו לפתוח את התמונה. שומרים אותה כ-JPG או PNG ומנסים שוב')); i.src = src; });
}

const spacing = (ctx: Ctx, px: number) => { if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`; }; // ריווח אותיות (בדפדפן שתומך)

export function wrap(ctx: Ctx, text: string, width: number): string[] {   // שבירת שורות לפי רוחב (רווח רגיל בלבד; רווח קשיח לא נשבר)
  const out: string[] = [];
  for (const para of text.split('\n')) {                                   // ירידת שורה ידנית נשמרת
    let line = '';
    for (const w of para.split(' ').filter(Boolean)) {
      const t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > width) { out.push(line); line = w; } else line = t; // לא נכנס → שורה חדשה
    }
    out.push(line);
  }
  return out;
}

function frac(s: string): string {                                         // עברית ומספרים, כמו בתבנית: ½ ¼ ¾, סוגריים קצרים ומספר+מילה לא נשברים
  return s.replace(/ \(([^)]{1,14})\)/g, (_m, a: string) => ' (' + a.replace(/ /g, ' ') + ')')
    .replace(/(\d) (?=[^\d\s])/g, '$1 ')
    .replace(/(^|[^\d])1\/2(?!\d)/g, '$1½').replace(/(^|[^\d])1\/4(?!\d)/g, '$1¼').replace(/(^|[^\d])3\/4(?!\d)/g, '$1¾');
}

let grainC: HTMLCanvasElement | null = null;                               // גרעין נייר (נוצר פעם אחת)
function grain(): HTMLCanvasElement {
  if (grainC) return grainC;
  const c = document.createElement('canvas'); c.width = 540; c.height = 960; // חצי גודל, נמתח – גרעין רך
  const x = c.getContext('2d')!, d = x.createImageData(540, 960);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 28; }
  x.putImageData(d, 0, 0); return (grainC = c);
}

function cover(ctx: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number, focus = '50% 50%') { // כמו object-fit: cover + object-position
  const [fx, fy] = focus.split(/\s+/).map((p) => (parseFloat(p) || 50) / 100);
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) * fx, y + (h - dh) * (fy ?? 0.5), dw, dh); ctx.restore();
}

function logoAt(ctx: Ctx, logo: HTMLImageElement) {                       // הלוגו המקורי, שלם, בפינה השמאלית העליונה (כמו בכל המשפחות)
  const bw = 230, bh = 245, s = Math.min(bw / logo.naturalWidth, bh / logo.naturalHeight), w = logo.naturalWidth * s, h = logo.naturalHeight * s;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
  ctx.drawImage(logo, 55 + (bw - w) / 2, 175 + (bh - h) / 2, w, h); ctx.restore();
}

function text(ctx: Ctx, s: string, right: number, midY: number, font: string, color: string, ls = 0, shadow = false) { // שורה אחת, מיושרת לימין
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; spacing(ctx, ls);
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2; }
  ctx.fillText(s, right, midY); ctx.restore();
}

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('הציור נכשל'))), 'image/jpeg', 0.92)); // JPG איכותי (קטן מ-PNG)

// ===================== מתכון =====================
export interface Recipe { title: string; subtitle?: string; ingredients: string[]; steps: string[]; tip?: string; meta?: string; focus?: string }
type Part = 'single' | 'p1' | 'p2';
const PAPER = '#faf6ef', INK = '#2a1e14', ACC = '#8a5a2a';                 // הטוקנים של התבנית
const SIDE = 80, R = W - SIDE, LIMIT = 1920 - 230 - 60;                    // שוליים, הקצה הימני, תחתית התוכן
const UNDER = 1520;                                                        // תחתית המצרכים: מתחתם "המתכונים של נחמי" והלוגו (התבנית שאושרה 12.12)
const LEVELS = [{ hero: 1040, ing: 38, st: 40 }, { hero: 960, ing: 38, st: 40 }, { hero: 900, ing: 36, st: 38 }, { hero: 840, ing: 36, st: 36 }, { hero: 800, ing: 34, st: 34 }]; // קודם תמונה קטנה, אחר כך טקסט
const F = { suez: (s: number) => `400 ${s}px NSuez`, frank: (w: number, s: number) => `${w} ${s}px NFrank`, as: (w: number, s: number) => `${w} ${s}px NAssist` };

function fitTitle(ctx: Ctx, t: string, part: Part): { size: number; lines: string[] } { // שורה אחת עד 84; אחרת שתי שורות מאוזנות
  const max = part === 'p2' ? 76 : 112, min = part === 'p2' ? 64 : 84, two = part === 'p2' ? 68 : 96;
  for (let s = max; s >= min; s -= 4) { ctx.font = F.suez(s); if (ctx.measureText(t).width <= W - 2 * SIDE) return { size: s, lines: [t] }; }
  ctx.font = F.suez(two); const w = t.split(' '); let best = [t], bestW = Infinity;
  for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width); if (m < bestW) { bestW = m; best = [a, b]; } }
  return { size: two, lines: best };
}

type Op = (ctx: Ctx) => void;                                              // פעולת ציור (נאספות בזמן המדידה)

function recipeLayout(ctx: Ctx, d: Recipe, part: Part, L: (typeof LEVELS)[number]) { // מודד ומחזיר: איפה הכול, ועד איפה זה מגיע
  const ops: Op[] = [], hero = part === 'p2' ? 460 : L.hero, st = part === 'p2' ? L.st + 2 : L.st;
  const tf = fitTitle(ctx, d.title, part), tlh = tf.size * 1.02, th = tf.lines.length * tlh;
  const top = part === 'p2' ? hero + 10 : hero - 28 - th;                  // תחתית שם המנה 28 פיקסלים מעל תחתית התמונה
  let y = top;
  tf.lines.forEach((l, i) => { const yy = y + i * tlh + tlh / 2; ops.push((c) => text(c, l, R, yy, F.suez(tf.size), INK)); });
  y += th;
  const sub = part === 'p2' ? 'המשך · אופן ההכנה' : d.subtitle?.trim();
  if (sub) { ctx.font = F.frank(500, 40); for (const l of wrap(ctx, sub, W - 2 * SIDE)) { const yy = y + 10 + 26; ops.push((c) => text(c, l, R, yy, F.frank(500, 40), ACC, 2)); y += 52; } y += 10; }
  const colsTop = y + 64;
  const h3 = (label: string, right: number, yy: number) => ops.push((c) => text(c, label, right, yy + 20, F.as(800, 30), ACC, 6)); // כותרת עמודה

  const ingList = (right: number, width: number, items: string[], y0: number) => { // מצרכים בעמודה אחת; מחזיר את התחתית
    let yy = y0;
    items.forEach((it, i) => {
      if (it.startsWith('#')) { if (i) yy += 14; const s = it.slice(1).trim(), m = yy + 21; ops.push((c) => text(c, s, right, m, F.as(800, 30), ACC, 3)); yy += 42; return; } // כותרת קבוצה
      ctx.font = F.frank(500, L.ing); for (const l of wrap(ctx, frac(it), width)) { const m = yy + L.ing * 0.75; ops.push((c) => text(c, l, right, m, F.frank(500, L.ing), INK)); yy += L.ing * 1.5; }
    });
    return yy;
  };
  const stepList = (right: number, width: number, y0: number) => {         // שלבים ממוספרים + טיפ; מחזיר את התחתית
    let yy = y0;
    d.steps.forEach((s, n) => {
      const first = yy; ops.push((c) => text(c, String(n + 1), right, first + st * 0.7 - 2, F.suez(st + 8), ACC));
      ctx.font = F.frank(500, st); for (const l of wrap(ctx, frac(s), width - 62)) { const m = yy + st * 0.7; ops.push((c) => text(c, l, right - 62, m, F.frank(500, st), INK)); yy += st * 1.4; }
      yy += 16;
    });
    if (d.tip?.trim()) {
      yy += 14; const line = yy; ops.push((c) => { c.fillStyle = ACC; c.fillRect(right - width, line, width, 3); });
      yy += 25; h3('טיפ', right, yy); yy += 56;
      ctx.font = F.frank(500, st); for (const l of wrap(ctx, frac(d.tip.trim()), width)) { const m = yy + st * 0.7; ops.push((c) => text(c, l, right, m, F.frank(500, st), INK)); yy += st * 1.4; }
    }
    return yy;
  };

  let bottom: number;
  if (part === 'single') {                                                 // מצרכים מימין (380), הכנה משמאל
    h3('מצרכים', R - 29, colsTop); const ib = ingList(R - 29, 351, d.ingredients, colsTop + 56);
    h3('הכנה', R - 420, colsTop); const sb = stepList(R - 420, 500, colsTop + 56);
    bottom = ib <= UNDER ? sb : LIMIT + 1;                                 // המצרכים נגמרים מעל הלוגו; ההכנה יכולה לרדת עד הסוף
    ops.push((c) => { c.fillStyle = ACC; c.fillRect(R - 3, colsTop, 3, ib - colsTop); }); // הקו של עמודת המצרכים, רק לגובה הרשימה
  } else if (part === 'p1') {                                              // כרטיס 1/2: מצרכים ברוחב מלא (שתי עמודות מעל 7)
    h3('מצרכים', R, colsTop); const y0 = colsTop + 56, it = d.ingredients;
    if (it.length > 7) {
      const groups = it.filter((x) => x.startsWith('#')).length;
      let cut = Math.ceil(it.length / 2);                                   // חצי-חצי
      if (groups === 2) cut = it.findIndex((x, i) => i > 0 && x.startsWith('#')); // שתי קבוצות: כל אחת בעמודה
      const a = ingList(R, 430, it.slice(0, cut), y0), b = ingList(R - 490, 430, it.slice(cut), y0);
      bottom = Math.max(a, b); const bb = bottom; ops.push((c) => { c.fillStyle = ACC; c.fillRect(R - 461, y0, 3, bb - y0); }); // קו בין העמודות
    } else bottom = ingList(R, W - 2 * SIDE, it, y0);
    const n = bottom + 34; ops.push((c) => text(c, 'ההכנה בסטטוס הבא ←', R, n + 22, F.as(700, 34), ACC, 1)); bottom = n + 44;
    bottom += LIMIT - UNDER;                                                 // ברוחב מלא – חייב להיגמר מעל הלוגו
  } else { h3('הכנה', R, colsTop); bottom = stepList(R, W - 2 * SIDE, colsTop + 56) + LIMIT - UNDER; } // כרטיס 2/2: הכנה ברוחב מלא, מעל הלוגו
  return { ops, hero, top, bottom };
}

function drawRecipe(img: HTMLImageElement, logo: HTMLImageElement, d: Recipe, part: Part, lay: ReturnType<typeof recipeLayout>): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d')!;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); ctx.drawImage(grain(), 0, 0, W, H); // נייר עם גרעין
  const h = lay.hero; cover(ctx, img, 0, 0, W, h, d.focus);                 // תמונת המנה
  const fade = Math.max(0.2, Math.min(0.7, (lay.top - 220) / h)), g = ctx.createLinearGradient(0, 0, 0, h); // הצללה למעלה, ונמוג לנייר למטה
  g.addColorStop(0, 'rgba(0,0,0,.32)'); g.addColorStop(Math.min(300 / h, fade * 0.9), 'rgba(0,0,0,.14)'); g.addColorStop(Math.min(420 / h, fade), 'rgba(0,0,0,0)');
  g.addColorStop(fade, 'rgba(250,246,239,0)'); g.addColorStop(1, PAPER); ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
  if (part !== 'single') text(ctx, part === 'p1' ? '1/2' : '2/2', R, 225, F.as(700, 30), '#fff', 4, true); // מספר הכרטיס למעלה
  for (const op of lay.ops) op(ctx);                                       // הגוף
  ctx.save(); ctx.font = F.as(700, 34); ctx.fillStyle = ACC; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; spacing(ctx, 4);
  ctx.fillText('המתכונים של נחמי', 810, 1570); ctx.restore();             // התווית, ממורכזת מתחת לעמודת המצרכים
  const bw = 230, bh = 245, s = Math.min(bw / logo.naturalWidth, bh / logo.naturalHeight), w = logo.naturalWidth * s, lh = logo.naturalHeight * s;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
  ctx.drawImage(logo, 695 + (bw - w) / 2, 1600 + (bh - lh) / 2, w, lh); ctx.restore(); // הלוגו המקורי, שלם, מתחת לתווית
  return c;
}

export async function recipeCards(photo: string, d: Recipe): Promise<{ cards: HTMLCanvasElement[]; ok: boolean }> { // כרטיס אחד, או שניים כשהמתכון ארוך
  await brandFonts();
  const [img, logo] = await Promise.all([loadImg(photo), loadImg(`${BASE}brand-logo.png`)]);
  const ctx = document.createElement('canvas').getContext('2d')!;          // קנבס למדידה בלבד
  const fit = (part: Part) => { for (const L of LEVELS) { const lay = recipeLayout(ctx, d, part, L); if (lay.bottom <= LIMIT) return lay; } return null; };
  const one = fit('single');
  if (one) return { cards: [drawRecipe(img, logo, d, 'single', one)], ok: true };
  const p1 = fit('p1'), p2 = fit('p2');                                    // פיצול לשני כרטיסים
  const last = LEVELS[LEVELS.length - 1];
  return { cards: [drawRecipe(img, logo, d, 'p1', p1 ?? recipeLayout(ctx, d, 'p1', last)), drawRecipe(img, logo, d, 'p2', p2 ?? recipeLayout(ctx, d, 'p2', last))], ok: !!(p1 && p2) };
}

// ===================== מחמאה מהקהילה =====================
// שפה A של נחמי: סגול חציל, קרם וזהב. ההודעות בבועות וואטסאפ קרם עם מסגרת זהב. בלי שמות ובלי טלפונים.
const P = { deep: '#2a1049', purple: '#3b1a63', gold: '#d4a94a', goldSoft: '#f0d58f', cream: '#fffaf0', ink: '#2a1e14', acc: '#8a5a2a' };
export interface Note { text: string; sign?: string }                     // הודעה + חתימה (לא חובה, למשל "אמא לשבעה מבני ברק")

function bg(ctx: Ctx) {                                                    // רקע סגול עם אור זהוב רך מלמעלה
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.purple); g.addColorStop(1, P.deep); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 260, 900); r.addColorStop(0, 'rgba(240,213,143,.22)'); r.addColorStop(1, 'rgba(240,213,143,0)'); ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.5; ctx.drawImage(grain(), 0, 0, W, H); ctx.globalAlpha = 1;
}

function heading(ctx: Ctx, title: string) {                             // כותרת עליונה + שם הכרטיס מתחת ללוגו, ברוחב מלא (מוקטן עד שנכנס)
  text(ctx, 'מה כותבים לנחמי 💛', R, 225, F.as(700, 30), P.goldSoft, 6);
  let s = 92; ctx.font = F.suez(s); while (s > 56 && ctx.measureText(title).width > W - 2 * SIDE) { s -= 4; ctx.font = F.suez(s); }
  text(ctx, title, R, 500, F.suez(s), P.cream);
}

function bubble(ctx: Ctx, x: number, y: number, w: number, h: number) {    // בועת וואטסאפ עם "זנב" בפינה הימנית העליונה
  const r = 30; ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w + 22, y); ctx.lineTo(x + w, y + 30); ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}

const TOP = 600, BOTTOM = 1920 - 230 - 70, BW = W - 2 * SIDE - 22;          // אזור הבועות, ורוחב בועה

function noteLayout(ctx: Ctx, notes: Note[], size: number) {               // גובה כל בועה בגודל טקסט נתון
  return notes.map((n) => { ctx.font = F.frank(500, size); const lines = wrap(ctx, n.text.trim(), BW - 80); return { lines, h: lines.length * size * 1.45 + 64 + (n.sign?.trim() ? 52 : 0) }; });
}

function drawNotes(logo: HTMLImageElement, notes: Note[], size: number, title: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d')!;
  bg(ctx);
  heading(ctx, title);                                                     // "מילים חמות מהקהילה"
  const lay = noteLayout(ctx, notes, size), gap = 44, total = lay.reduce((a, b) => a + b.h, 0) + gap * (lay.length - 1);
  let y = TOP + Math.max(0, (BOTTOM - TOP - total) / 2);                    // הבועות במרכז האזור
  lay.forEach((l, i) => {
    const x = SIDE;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; bubble(ctx, x, y, BW, l.h); ctx.fillStyle = P.cream; ctx.fill(); ctx.restore();
    bubble(ctx, x, y, BW, l.h); ctx.lineWidth = 4; ctx.strokeStyle = P.gold; ctx.stroke();       // מסגרת זהב
    let ty = y + 32;
    for (const line of l.lines) { text(ctx, line, x + BW - 40, ty + size * 0.72, F.frank(500, size), P.ink); ty += size * 1.45; }
    const s = notes[i].sign?.trim(); if (s) text(ctx, '— ' + s, x + BW - 40, ty + 24, F.as(700, 30), P.acc, 1);
    y += l.h + gap;
  });
  logoAt(ctx, logo);
  return c;
}

export async function complimentCards(notes: Note[], title = 'מילים חמות מהקהילה'): Promise<HTMLCanvasElement[]> { // כמה שיותר הודעות בכרטיס; מה שלא נכנס – לכרטיס הבא
  await brandFonts();
  const logo = await loadImg(`${BASE}brand-logo.png`), ctx = document.createElement('canvas').getContext('2d')!;
  const list = notes.filter((n) => n.text.trim()), cards: HTMLCanvasElement[] = [];
  const fits = (g: Note[], s: number) => noteLayout(ctx, g, s).reduce((a, b) => a + b.h, 0) + 44 * (g.length - 1) <= BOTTOM - TOP;
  let i = 0;
  while (i < list.length) {
    let n = 1; while (i + n < list.length && fits(list.slice(i, i + n + 1), 40)) n++; // כמה נכנסות יחד (בגודל קריא)
    const group = list.slice(i, i + n); let size = 64; while (size > 34 && !fits(group, size)) size -= 2; // הכי גדול שנכנס
    cards.push(drawNotes(logo, group, size, title)); i += n;
  }
  return cards;
}

export async function screenshotCard(shot: string, title = 'מילים חמות מהקהילה', box: [number, number, number, number] | null = null): Promise<HTMLCanvasElement> { // הצילום עצמו במסגרת, חתוך להודעה (בלי השם והטלפון למעלה)
  await brandFonts();
  const [full, logo] = await Promise.all([loadImg(shot), loadImg(`${BASE}brand-logo.png`)]);
  let img: HTMLImageElement | HTMLCanvasElement = full;
  if (box) {                                                               // חיתוך לפי ה-AI, עם שוליים קטנים
    const pad = 12, y0 = Math.max(0, box[0] - pad), x0 = Math.max(0, box[1] - pad), y1 = Math.min(1000, box[2] + pad), x1 = Math.min(1000, box[3] + pad);
    const cut = document.createElement('canvas'), sx = full.naturalWidth / 1000, sy = full.naturalHeight / 1000;
    cut.width = Math.round((x1 - x0) * sx); cut.height = Math.round((y1 - y0) * sy);
    cut.getContext('2d')!.drawImage(full, x0 * sx, y0 * sy, cut.width, cut.height, 0, 0, cut.width, cut.height);
    img = cut;
  }
  const iw = img instanceof HTMLCanvasElement ? img.width : img.naturalWidth, ih = img instanceof HTMLCanvasElement ? img.height : img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d')!;
  bg(ctx); heading(ctx, title);
  const bw = W - 2 * SIDE, bh = BOTTOM - TOP, s = Math.min(bw / iw, bh / ih), w = iw * s, h = ih * s;
  const x = (W - w) / 2, y = TOP + (bh - h) / 2;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12; ctx.fillStyle = P.gold; ctx.beginPath(); ctx.roundRect(x - 10, y - 10, w + 20, h + 20, 34); ctx.fill(); ctx.restore(); // מסגרת זהב
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 26); ctx.clip(); ctx.drawImage(img, x, y, w, h); ctx.restore();
  logoAt(ctx, logo);
  return c;
}
