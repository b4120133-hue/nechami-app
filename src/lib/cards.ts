// כרטיסי סטטוס שנחמי מכינה לבד באפליקציה (בקשת 17.12): מתכון בתבנית "המתכונים של נחמי", ומחמאה מהקהילה.
// הציור נעשה בטלפון, בלי שרת ובלי עלות: המחמאה על קנבס 1080×1920, המתכון על התבנית של המפעיל (1080×1920, תבנית הסכו"ם מ-24.12).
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

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('הציור נכשל'))), 'image/jpeg', 0.95)); // JPG באיכות גבוהה (פחות טשטוש)

// ===================== מתכון =====================
// התבנית החדשה של המפעיל (24.12.26, 9:16): רקע אחד לאחד מהתבנית שעיצב (public/recipe-bg-cutlery-x3.webp – מוגדלת פי 3, חדה) – הקלף, הגל בזהב, הלב, הכותרות עם האייקונים, הקו האמצעי והבד הסגול עם המפית והסכו"ם.
// מעל הגל: תמונת המנה. הלוגו המקורי קטן על הנייר מתחת לגל משמאל. העיגולים והנקודות מצוירים ליד כל שורה. המקור והקוד שהכין את השכבות: production/2026-12-23-recipe-template-upscale/operator-template-2412/
export interface Recipe { title: string; subtitle?: string; ingredients: string[]; steps: string[]; tip?: string; meta?: string; focus?: string }
type Part = 'single' | 'p1' | 'p2';
export const RW = 1080, RH = 1920;                                         // גודל כרטיס המתכון: 9:16 כמו התבנית החדשה (24.12)
const TW = 1080, TH = 1920, K = RW / TW;                                   // מציירים בקואורדינטות 1080×1920 (התבנית 756×1344 כפול 1.43), K=1
const SHARP = 2;                                                           // נחמי 23.12: "לחדד" – הכרטיס נשמר בגודל כפול (2160×3840)
const INK = '#2b1a2f', PLUM = '#3d1652', WINE = '#4c1734', GOLD_D = '#8d6220'; // צבעי הטקסט
const SIDE = 80, R = W - SIDE;                                             // שוליים לכרטיס המחמאה (שם 1080×1920)
const F = { suez: (s: number) => `400 ${s}px NSuez`, frank: (w: number, s: number) => `${w} ${s}px NFrank`, as: (w: number, s: number) => `${w} ${s}px NAssist` };
const LOGO = { x: 44, y: 629, w: 137 };                                    // מקום הלוגו כמו בדוגמה של המפעיל: שמאל הנייר, מתחת לסיבוב הגל
const PHOTO_H = 640;                                                       // תמונת המנה: מלמעלה עד מתחת לגל (הגל יורד עד 613 בצד ימין)
const TITLE_TOP = 545, TITLE_BOT = 830, HEART = 849;                       // אזור שם המנה: מתחת לגל באמצע, מעל הלב
const ING = { right: 1000, dot: 6 }, STEP = { cx: 612, r: 24 };            // נקודות המצרכים מימין (תחת הסל); עיגולי ההכנה משמאל לקו האמצעי (651)
const C_TOP = 990, LIM_ING = 1530, LIM_STEP = 1640;                         // מתחת לכותרות; מימין עד מעל המפית והסכו"ם, משמאל עד הגל התחתון
const LEVELS = [{ ing: 38, st: 36 }, { ing: 36, st: 34 }, { ing: 34, st: 32 }, { ing: 32, st: 30 }, { ing: 30, st: 28 }, { ing: 29, st: 27 }, { ing: 28, st: 26 }]; // מקטינים עד שנכנס

function centered(ctx: Ctx, s: string, y: number, font: string, color: string) { // שורה ממורכזת
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, TW / 2, y); ctx.restore();
}

function fitTitle(ctx: Ctx, t: string, part: Part): { size: number; lines: string[] } { // שורה אחת אם נכנס; אחרת שתי שורות מאוזנות
  const max = part === 'p2' ? 80 : 104, min = part === 'p2' ? 64 : 84, two = part === 'p2' ? 68 : 88, w = TW - 2 * 200; // גדלים; רוחב 680 באמצע – לא נוגע בלוגו משמאל
  for (let s = max; s >= min; s -= 4) { ctx.font = F.suez(s); if (ctx.measureText(t).width <= w) return { size: s, lines: [t] }; }
  ctx.font = F.suez(two); const ws = t.split(' '); let best = [t], bestW = Infinity;
  for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), b = ws.slice(i).join(' '), m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width); if (m < bestW) { bestW = m; best = [a, b]; } } // החלוקה הכי מאוזנת
  return { size: two, lines: best };
}

const dot = (c: Ctx, x: number, y: number) => { c.save(); c.fillStyle = '#c39a4e'; c.beginPath(); c.arc(x, y, ING.dot, 0, Math.PI * 2); c.fill(); c.restore(); }; // נקודת זהב כמו בתבנית
function badge(c: Ctx, cx: number, cy: number, n: number, r: number) {      // עיגול זהב עם ספרה לבנה, כמו בתבנית
  c.save(); const g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, '#c9a057'); g.addColorStop(1, '#9e7130'); c.fillStyle = g;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();               // העיגול
  c.font = F.as(800, r * 1.25); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), cx, cy + 1); c.restore(); // המספר
}

type Op = (ctx: Ctx) => void;                                              // פעולת ציור (נאספות בזמן המדידה)

function recipeLayout(ctx: Ctx, d: Recipe, part: Part, L: (typeof LEVELS)[number]) { // מודד; מחזיר את הציור והאם נכנס
  const ops: Op[] = []; let ok = true;                                     // ok = הכול בתוך הקלף
  const tf = fitTitle(ctx, d.title, part), tlh = tf.size * 1.08;           // שם המנה
  const sub = part === 'p2' ? 'המשך · אופן ההכנה' : d.subtitle?.trim();     // שורה מתחת לשם
  ctx.font = F.frank(600, 38); const subL = sub ? wrap(ctx, sub, TW - 400) : []; // שורות תת-הכותרת, באותו רוחב כמו השם
  const blockH = tf.lines.length * tlh + subL.length * 48;                 // גובה כל הכותרת
  let y = Math.max(TITLE_TOP, (TITLE_TOP + TITLE_BOT - blockH) / 2);      // ממורכז באזור שבין הגל ללב
  tf.lines.forEach((l, i) => { const yy = y + tlh / 2; ops.push((c) => centered(c, l, yy, F.suez(tf.size), i ? WINE : PLUM)); y += tlh; }); // השם
  subL.forEach((l) => { const yy = y + 22; ops.push((c) => centered(c, l, yy, F.frank(600, 38), GOLD_D)); y += 48; }); // תת-כותרת
  if (y > HEART - 18) ok = false;                                          // הכותרת נוגעת בלב

  const ingList = (right: number, width: number, items: string[], y0: number) => { // מצרכים עם נקודות זהב; מחזיר את התחתית
    let yy = y0;
    items.forEach((it, i) => {
      if (it.startsWith('#')) { if (i) yy += 14; const s = it.slice(1).trim().replace(/:?$/, ':'), m = yy + 20; ops.push((c) => text(c, s, right - 4, m, F.as(800, L.ing - 2), GOLD_D)); yy += L.ing + 12; return; } // כותרת קבוצה בזהב
      ctx.font = F.frank(500, L.ing); wrap(ctx, frac(it), width - 34).forEach((l, k) => { const m = yy + L.ing * 0.7; ops.push((c) => { if (!k) dot(c, right, m); text(c, l, right - 24, m, F.frank(500, L.ing), INK); }); yy += L.ing * 1.38; }); // שורה (נקודה רק בראשונה)
      yy += 6;                                                             // מרווח קטן בין מצרכים
    });
    return yy;
  };
  const stepList = (cx: number, width: number, y0: number) => {           // שלבים עם עיגולי מספרים; מחזיר את התחתית
    let yy = y0; const st = L.st, r = STEP.r;
    d.steps.forEach((s, n) => {
      const first = yy + Math.max(r, st * 0.7);                            // מרכז העיגול = אמצע השורה הראשונה
      ops.push((c) => badge(c, cx, first, n + 1, r));                      // העיגול
      ctx.font = F.frank(500, st); const ls = wrap(ctx, frac(s), width);   // השורות של השלב
      ls.forEach((l, k) => { const m = first + k * st * 1.32; ops.push((c) => text(c, l, cx - r - 14, m, F.frank(500, st), INK)); }); // הטקסט משמאל לעיגול
      yy = Math.max(first + r, first + (ls.length - 1) * st * 1.32 + st * 0.7) + 12; // השלב הבא
    });
    if (d.tip?.trim()) {                                                   // טיפ (לא חובה)
      yy += 6; const t0 = yy; ops.push((c) => text(c, 'טיפ:', cx + r, t0 + 18, F.as(800, st), GOLD_D)); yy += st + 12;
      ctx.font = F.frank(500, st); for (const l of wrap(ctx, frac(d.tip.trim()), width + 2 * r + 14)) { const m = yy + st * 0.7; ops.push((c) => text(c, l, cx + r, m, F.frank(500, st), INK)); yy += st * 1.32; }
    }
    return yy;
  };

  if (part === 'single' && !d.steps.length) {                             // רק מצרכים (בלי הכנה): בשתי עמודות על כל הרוחב
    const it = d.ingredients, cut = Math.ceil(it.length / 2);              // חצי-חצי
    const b = it.length > 5 ? Math.max(ingList(ING.right, 430, it.slice(0, cut), C_TOP), ingList(530, 450, it.slice(cut), C_TOP)) : ingList(ING.right, ING.right - 90, it, C_TOP); // שתי עמודות: 1000→570 ו-530→80
    if (b > LIM_ING) ok = false;
  } else if (part === 'single') {                                          // כמו בתבנית: מצרכים מימין לקו, הכנה משמאל
    const ib = ingList(ING.right, ING.right - 680, d.ingredients, C_TOP);    // עד הקו האמצעי (651)
    const sb = stepList(STEP.cx, STEP.cx - STEP.r - 14 - 50, C_TOP);         // עד השוליים השמאליים (50)
    if (ib > LIM_ING || sb > LIM_STEP) ok = false;
  } else if (part === 'p1') {                                              // כרטיס 1/2: רק מצרכים (בשתי עמודות כשיש הרבה)
    const it = d.ingredients; let b: number;
    if (it.length > 7) {
      const groups = it.filter((x) => x.startsWith('#')).length;
      let cut = Math.ceil(it.length / 2);                                   // חצי-חצי
      if (groups === 2) cut = it.findIndex((x, i) => i > 0 && x.startsWith('#')); // שתי קבוצות: כל אחת בעמודה
      b = Math.max(ingList(ING.right, 430, it.slice(0, cut), C_TOP), ingList(530, 450, it.slice(cut), C_TOP)); // שתי עמודות בתבנית החדשה
    } else b = ingList(ING.right, ING.right - 90, it, C_TOP);
    const n = b + 20; ops.push((c) => text(c, 'אופן ההכנה בסטטוס הבא ←', ING.right, n + 20, F.as(700, 34), GOLD_D, 1)); // הפניה לכרטיס הבא
    if (n + 40 > LIM_ING) ok = false;
  } else if (stepList(ING.right - 4, ING.right - 4 - STEP.r - 14 - 70, C_TOP) > LIM_ING) ok = false; // כרטיס 2/2: ההכנה ברוחב מלא
  return { ops, ok };
}

let tplP: Promise<HTMLImageElement[]> | null = null;                       // קובצי התבנית (נטענים פעם אחת)
const tplFiles = () => (tplP ??= Promise.all(['recipe-bg-cutlery-x3.webp', 'recipe-bg-cutlery-plain-x3.webp', 'recipe-head-cutlery-ing-x3.png', 'recipe-head-cutlery-steps-x3.png'].map((f) => loadImg(BASE + f))).catch((e) => { tplP = null; throw e; })); // התבנית החדשה (24.12), פי 3 (2268×4032); הקבצים הישנים נשארו בתיקייה

function drawRecipe(img: HTMLImageElement, logo: HTMLImageElement, tpl: HTMLImageElement[], d: Recipe, part: Part, ops: Op[]): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = RW * SHARP; c.height = RH * SHARP; const ctx = c.getContext('2d')!; // פי 2 – טקסט, לוגו ותמונה חדים יותר
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';    // הגדלה/הקטנה של תמונות באיכות הכי טובה
  ctx.scale(K * SHARP, K * SHARP);                                         // מכאן הכול בקואורדינטות של התבנית
  ctx.fillStyle = '#3a1552'; ctx.fillRect(0, 0, TW, PHOTO_H);              // סגול מתחת לתמונה (אם היא שקופה)
  cover(ctx, img, 0, 0, TW, PHOTO_H, d.focus);                             // תמונת המנה מעל הגל
  const sh = ctx.createLinearGradient(0, 0, 0, 420); sh.addColorStop(0, 'rgba(42,12,60,.45)'); sh.addColorStop(1, 'rgba(42,12,60,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, TW, 420); // הצללה רכה למעלה (מאחורי מספר הכרטיס 1/2)
  const [full, plain, hIng, hSteps] = tpl;
  const noSteps = part === 'single' && !d.steps.length;                    // מתכון בלי שלבי הכנה
  ctx.drawImage(part === 'single' && !noSteps ? full : plain, 0, 0, TW, TH); // התבנית; בכרטיס מפוצל או בלי הכנה – בלי הכותרות והקו
  const hs = TW / full.naturalWidth;                                       // יחס קובצי התבנית (פי 3) לקואורדינטות הציור
  if (part === 'p1' || noSteps) ctx.drawImage(hIng, 743, 894, hIng.naturalWidth * hs, hIng.naturalHeight * hs); // הכותרת "המצרכים" בדיוק במקומה בתבנית
  if (part === 'p2') ctx.drawImage(hSteps, 1023 - hSteps.naturalWidth * hs, 894, hSteps.naturalWidth * hs, hSteps.naturalHeight * hs); // "אופן ההכנה" מימין, באותו גובה ובאותו גודל
  const lw = LOGO.w, lh = lw * logo.naturalHeight / logo.naturalWidth;     // בקשת נחמי (23.12): הלוגו המקורי, שלם, קטן – על הנייר מתחת לסיבוב של הגל, לא על התמונה (שלא יחתכו אותו)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4; ctx.drawImage(logo, LOGO.x, LOGO.y, lw, lh); ctx.restore(); // צל עדין על הנייר
  if (part !== 'single') text(ctx, part === 'p1' ? '1/2' : '2/2', TW - 50, 70, F.as(700, 36), '#fff', 4, true); // מספר הכרטיס
  for (const op of ops) op(ctx);                                           // הכותרת והתוכן
  return c;
}

export async function recipeCards(photo: string, d: Recipe): Promise<{ cards: HTMLCanvasElement[]; ok: boolean }> { // כרטיס אחד, או שניים כשהמתכון ארוך
  await brandFonts();
  const [img, logo, tpl] = await Promise.all([loadImg(photo), loadImg(`${BASE}brand-logo.png`), tplFiles()]);
  const ctx = document.createElement('canvas').getContext('2d')!;          // קנבס למדידה בלבד
  const fit = (part: Part) => { for (const L of LEVELS) { const lay = recipeLayout(ctx, d, part, L); if (lay.ok) return lay; } return null; }; // הגודל הכי גדול שנכנס
  const one = fit('single');
  if (one) return { cards: [drawRecipe(img, logo, tpl, d, 'single', one.ops)], ok: true };
  const last = LEVELS[LEVELS.length - 1], p1 = fit('p1'), p2 = fit('p2'); // פיצול לשני כרטיסים
  return { cards: [drawRecipe(img, logo, tpl, d, 'p1', (p1 ?? recipeLayout(ctx, d, 'p1', last)).ops), drawRecipe(img, logo, tpl, d, 'p2', (p2 ?? recipeLayout(ctx, d, 'p2', last)).ops)], ok: !!(p1 && p2) };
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
