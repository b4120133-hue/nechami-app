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
// התבנית המעודכנת של המפעיל (29.12.26, 9:16): רקע לילך בהיר, תמונת המנה במסגרת כפולה (זהב דק + סגול) עם סרט סגול "מתכון של נחמי" למעלה,
// הלוגו המקורי שלם בפינה השמאלית התחתונה של התמונה, שם המנה גדול בסגול, קו זהב עם יהלום, ושתי עמודות: "רכיבים" מימין ו"אופן ההכנה" משמאל.
// הכול מצויר בקוד (בלי קובצי רקע). המידות לפי הדוגמה שהמפעיל שלח (900×1600) כפול 1.2.
export interface Recipe { title: string; subtitle?: string; ingredients: string[]; steps: string[]; tip?: string; meta?: string; focus?: string }
type Part = 'single' | 'p1' | 'p2';
export const RW = 1080, RH = 1920;                                         // גודל כרטיס המתכון: 9:16
const TW = 1080, SHARP = 2;                                                // קואורדינטות הציור; נשמר בגודל כפול (חד)
const BG = '#EFE6F7', INK = '#3A2C42', PURPLE = '#6B3C82', GOLD = '#D4A14A', GOLD_D = '#B8862F'; // הצבעים מקוד התבנית של המפעיל (29.12)
const SIDE = 80, R = W - SIDE;                                             // שוליים לכרטיס המחמאה (שם 1080×1920)
const F = { suez: (s: number) => `400 ${s}px NSuez`, frank: (w: number, s: number) => `${w} ${s}px NFrank`, as: (w: number, s: number) => `${w} ${s}px NAssist` };
const FRAME = { x: 97, y: 79, w: 886, h: 843 };                            // המסגרת החיצונית (זהב דק)
const PHOTO = { x: 126, y: 106, w: 828, h: 788 };                          // התמונה בתוך המסגרת הסגולה
const PHOTO_P2 = { h: 430 };                                               // בכרטיס ההמשך – תמונה נמוכה יותר
const LOGO = { x: 140, w: 200, bottomGap: 26 };                            // הלוגו בפינה השמאלית התחתונה של התמונה
const COL = { right: 990, mid: 540, left: 90, gap: 30 };                   // עמודות: רכיבים 990→570, הכנה 510→90
const LIMIT = 1860;                                                        // התחתית המותרת
const LEVELS = [{ ing: 40, st: 38 }, { ing: 38, st: 36 }, { ing: 36, st: 34 }, { ing: 34, st: 32 }, { ing: 32, st: 30 }, { ing: 30, st: 28 }, { ing: 28, st: 26 }, { ing: 26, st: 24 }, { ing: 24, st: 23 }]; // מקטינים עד שנכנס
const PHOTO_HS = [788, 640, 500, 400];                                     // מתכון ארוך: קודם מקטינים כתב, ואז גם את התמונה – תמיד כרטיס אחד (בקשת המפעיל 31.12)

function centered(ctx: Ctx, s: string, y: number, font: string, color: string) { // שורה ממורכזת
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, TW / 2, y); ctx.restore();
}

function fitTitle(ctx: Ctx, t: string, part: Part): { size: number; lines: string[] } { // שורה אחת אם נכנס; אחרת שתי שורות מאוזנות
  const max = part === 'p2' ? 84 : 104, min = part === 'p2' ? 64 : 80, two = part === 'p2' ? 66 : 84, w = TW - 2 * 110; // רוחב השם
  for (let s = max; s >= min; s -= 4) { ctx.font = F.as(800, s); if (ctx.measureText(t).width <= w) return { size: s, lines: [t] }; }
  ctx.font = F.as(800, two); const ws = t.split(' '); let best = [t], bestW = Infinity;
  for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), b = ws.slice(i).join(' '), m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width); if (m < bestW) { bestW = m; best = [a, b]; } } // החלוקה הכי מאוזנת
  return { size: two, lines: best };
}

const dot = (c: Ctx, x: number, y: number) => { c.save(); c.fillStyle = GOLD; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); c.restore(); }; // נקודת זהב
const hline = (c: Ctx, x1: number, x2: number, y: number, w = 2) => { c.save(); c.strokeStyle = GOLD; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke(); c.restore(); }; // קו זהב
function divider(c: Ctx, y: number) {                                      // קו זהב עם יהלום באמצע
  hline(c, COL.left, COL.mid - 74, y, 1.6); hline(c, COL.mid + 74, COL.right, y, 1.6); // שני הקווים
  c.save(); c.strokeStyle = GOLD; c.lineWidth = 1.6;                     // סלסול קטן משני צידי היהלום
  for (const k of [-1, 1]) { c.beginPath(); c.moveTo(COL.mid + k * 74, y); c.bezierCurveTo(COL.mid + k * 50, y - 14, COL.mid + k * 30, y + 12, COL.mid + k * 18, y); c.stroke(); c.beginPath(); c.arc(COL.mid + k * 46, y + 1, 6, 0, Math.PI * 2); c.stroke(); } // קו מתעקל ולולאה
  c.restore();
  c.save(); c.fillStyle = GOLD; c.beginPath(); c.moveTo(COL.mid, y - 11); c.lineTo(COL.mid + 11, y); c.lineTo(COL.mid, y + 11); c.lineTo(COL.mid - 11, y); c.closePath(); c.fill(); c.restore(); // היהלום
}
function header(c: Ctx, s: string, right: number, left: number, y: number) { // כותרת עמודה בסגול + קו זהב מתחת
  text(c, s, right, y, F.as(700, 56), PURPLE); hline(c, left, right, y + 50, 2);
}

type Op = (ctx: Ctx) => void;                                              // פעולת ציור (נאספות בזמן המדידה)

function recipeLayout(ctx: Ctx, d: Recipe, part: Part, L: (typeof LEVELS)[number], ph = part === 'p2' ? PHOTO_P2.h : PHOTO.h) { // מודד; מחזיר את הציור והאם נכנס (ph = גובה התמונה)
  const ops: Op[] = []; let ok = true;                                     // ok = הכול נכנס בכרטיס
  const frameBot = PHOTO.y + ph + (FRAME.y + FRAME.h - PHOTO.y - PHOTO.h); // תחתית המסגרת (לפי גובה התמונה)
  const tf = fitTitle(ctx, d.title, part), tlh = tf.size * 1.12;           // שם המנה
  const sub = part === 'p2' ? 'המשך · אופן ההכנה' : d.subtitle?.trim();     // שורה מתחת לשם
  ctx.font = F.frank(600, 36); const subL = sub ? wrap(ctx, sub, TW - 220) : [];
  let y = frameBot + 34;                                                   // מתחת למסגרת
  tf.lines.forEach((l) => { const yy = y + tlh / 2; ops.push((c) => centered(c, l, yy, F.as(800, tf.size), PURPLE)); y += tlh; }); // השם
  subL.forEach((l) => { const yy = y + 22; ops.push((c) => centered(c, l, yy, F.frank(600, 36), GOLD_D)); y += 46; }); // תת-כותרת
  const dy = y + 30; ops.push((c) => divider(c, dy));                      // הקו עם היהלום
  const hy = dy + 92, top = hy + 92;                                       // הכותרות, והתחלת התוכן

  const ingList = (right: number, width: number, items: string[], y0: number) => { // רכיבים עם נקודות זהב; מחזיר את התחתית
    let yy = y0;
    items.forEach((it, i) => {
      if (it.startsWith('#')) { if (i) yy += 12; const s = it.slice(1).trim().replace(/:?$/, ':'), m = yy + 20; ops.push((c) => text(c, s, right, m, F.as(800, L.ing - 2), GOLD_D)); yy += L.ing + 14; return; } // כותרת קבוצה בזהב
      ctx.font = F.as(500, L.ing); wrap(ctx, frac(it), width - 40).forEach((l, k) => { const m = yy + L.ing * 0.7; ops.push((c) => { if (!k) dot(c, right - 8, m); text(c, l, right - 34, m, F.as(500, L.ing), INK); }); yy += L.ing * 1.34; }); // שורה (נקודה רק בראשונה)
      yy += 8;                                                             // מרווח קטן בין רכיבים
    });
    return yy;
  };
  const stepList = (right: number, width: number, y0: number) => {        // שלבים ממוספרים "1." בזהב; מחזיר את התחתית
    let yy = y0; const st = L.st, nw = st * 1.5;                            // רוחב המספר
    d.steps.forEach((s, n) => {
      ctx.font = F.as(500, st); const ls = wrap(ctx, frac(s), width - nw);  // השורות של השלב
      const first = yy + st * 0.7;                                          // אמצע השורה הראשונה
      ops.push((c) => text(c, `${n + 1}.`, right, first, F.as(800, st), GOLD)); // המספר בזהב
      ls.forEach((l, k) => { const m = first + k * st * 1.34; ops.push((c) => text(c, l, right - nw, m, F.as(500, st), INK)); }); // הטקסט
      yy = first + (ls.length - 1) * st * 1.34 + st * 0.7 + 14;             // השלב הבא
    });
    if (d.tip?.trim()) {                                                   // טיפ (לא חובה)
      yy += 6; const t0 = yy; ops.push((c) => text(c, 'טיפ:', right, t0 + 18, F.as(800, st), GOLD_D)); yy += st + 12;
      ctx.font = F.as(500, st); for (const l of wrap(ctx, frac(d.tip.trim()), width)) { const m = yy + st * 0.7; ops.push((c) => text(c, l, right, m, F.as(500, st), INK)); yy += st * 1.34; }
    }
    return yy;
  };
  const rightW = COL.right - COL.mid - COL.gap, leftR = COL.mid - COL.gap, leftW = leftR - COL.left; // רוחב כל עמודה
  const twoCols = (items: string[]) => {                                   // רכיבים בשתי עמודות על כל הרוחב
    const groups = items.filter((x) => x.startsWith('#')).length; let cut = Math.ceil(items.length / 2);
    if (groups === 2) cut = items.findIndex((x, i) => i > 0 && x.startsWith('#')); // שתי קבוצות: כל אחת בעמודה
    return Math.max(ingList(COL.right, rightW, items.slice(0, cut), top), ingList(leftR, leftW, items.slice(cut), top));
  };

  if (part === 'single' && d.steps.length) {                               // כמו בדוגמה: רכיבים מימין, הכנה משמאל
    ops.push((c) => { header(c, 'רכיבים', COL.right, COL.mid + COL.gap, hy); header(c, 'אופן ההכנה', leftR, COL.left, hy); });
    if (Math.max(ingList(COL.right, rightW, d.ingredients, top), stepList(leftR, leftW, top)) > LIMIT) ok = false;
  } else if (part === 'single' || part === 'p1') {                          // רק רכיבים (בלי הכנה, או כרטיס 1/2)
    ops.push((c) => header(c, 'רכיבים', COL.right, COL.left, hy));
    let b = d.ingredients.length > 6 ? twoCols(d.ingredients) : ingList(COL.right, COL.right - COL.left, d.ingredients, top);
    if (part === 'p1') { const n = b + 24; ops.push((c) => text(c, 'אופן ההכנה בסטטוס הבא ←', COL.right, n + 20, F.as(700, 34), GOLD_D, 1)); b = n + 44; } // הפניה לכרטיס הבא
    if (b > LIMIT) ok = false;
  } else {                                                                 // כרטיס 2/2: ההכנה ברוחב מלא
    ops.push((c) => header(c, 'אופן ההכנה', COL.right, COL.left, hy));
    if (stepList(COL.right, COL.right - COL.left, top) > LIMIT) ok = false;
  }
  return { ops, ok };
}

function ribbon(c: Ctx, cy: number) {                                      // הסרט הסגול "מתכון של נחמי" במרכז ראש המסגרת
  const w = 360, h = 78, n = 22, x = TW / 2 - w / 2, y = cy - h / 2;       // מידות; n = עומק החיתוך בקצוות
  const shape = () => { c.beginPath(); c.moveTo(x + n, y); c.lineTo(x + w - n, y); c.lineTo(x + w, y + h / 2); c.lineTo(x + w - n, y + h); c.lineTo(x + n, y + h); c.lineTo(x, y + h / 2); c.closePath(); }; // צורת הסרט (משושה)
  c.save(); c.fillStyle = PURPLE; c.shadowColor = 'rgba(60,20,90,.25)'; c.shadowBlur = 10; c.shadowOffsetY = 3; shape(); c.fill(); c.restore(); // מילוי סגול כהה
  c.save(); c.strokeStyle = GOLD; c.lineWidth = 4; shape(); c.stroke(); c.restore(); // מסגרת זהב לסרט
  centered(c, 'מתכון של נחמי', cy + 2, F.as(700, 42), '#fff');              // הכיתוב
}

function drawRecipe(img: HTMLImageElement, logo: HTMLImageElement, d: Recipe, part: Part, ops: Op[], photoH?: number, inset?: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = RW * SHARP; c.height = RH * SHARP; const ctx = c.getContext('2d')!; // פי 2 – חד יותר
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';    // הקטנה/הגדלה באיכות הכי טובה
  ctx.scale(SHARP, SHARP);                                                 // מכאן הכול בקואורדינטות 1080×1920
  ctx.fillStyle = BG; ctx.fillRect(0, 0, RW, RH);                          // הרקע הלילך
  const ph = photoH ?? (part === 'p2' ? PHOTO_P2.h : PHOTO.h), fh = FRAME.h - PHOTO.h + ph; // גובה התמונה והמסגרת בכרטיס הזה
  ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(FRAME.x, FRAME.y, FRAME.w, fh); ctx.restore(); // מסגרת זהב דקה
  ctx.save(); ctx.fillStyle = '#fff'; ctx.fillRect(FRAME.x + 9, FRAME.y + 9, FRAME.w - 18, fh - 18); ctx.restore(); // פס לבן בין המסגרות
  ctx.save(); ctx.strokeStyle = PURPLE; ctx.lineWidth = 4; ctx.strokeRect(PHOTO.x - 10, PHOTO.y - 10, PHOTO.w + 20, ph + 20); ctx.lineWidth = 1.5; ctx.strokeRect(PHOTO.x - 3, PHOTO.y - 3, PHOTO.w + 6, ph + 6); ctx.restore(); // מסגרת סגולה כפולה
  cover(ctx, img, PHOTO.x, PHOTO.y, PHOTO.w, ph, d.focus);                 // תמונת המנה
  ctx.save(); ctx.strokeStyle = 'rgba(212,161,74,.75)'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]); ctx.strokeRect(PHOTO.x + 24, PHOTO.y + 24, PHOTO.w - 48, ph - 48); ctx.restore(); // קו זהב מקווקו עדין בתוך התמונה
  if (inset) {                                                             // הצלחת בקטן בפינה הימנית העליונה של התמונה (בקשת נחמי 1.1)
    const sz = Math.round(Math.min(320, ph * 0.5)), x = PHOTO.x + PHOTO.w - sz - 40, y = PHOTO.y + 56; // גודל ומקום
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; ctx.fillStyle = '#fff'; // צל ומסגרת לבנה
    ctx.beginPath(); ctx.roundRect(x - 10, y - 10, sz + 20, sz + 20, 22); ctx.fill(); ctx.restore(); // הכרטיסייה הלבנה
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, sz, sz, 14); ctx.clip(); cover(ctx, inset, x, y, sz, sz); ctx.restore(); // הצלחת בתוכה
    ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x - 10, y - 10, sz + 20, sz + 20, 22); ctx.stroke(); ctx.restore(); // קו זהב סביב
  }
  ribbon(ctx, FRAME.y + 4);                                                // הסרט למעלה
  const lw = part === 'p2' || ph < 560 ? 150 : LOGO.w, lh = lw * logo.naturalHeight / logo.naturalWidth; // הלוגו המקורי, שלם
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5; ctx.drawImage(logo, LOGO.x, PHOTO.y + ph - lh + LOGO.bottomGap, lw, lh); ctx.restore(); // בפינה השמאלית התחתונה
  if (part !== 'single') text(ctx, part === 'p1' ? '1/2' : '2/2', PHOTO.x + PHOTO.w - 24, PHOTO.y + 44, F.as(700, 36), '#fff', 4, true); // מספר הכרטיס
  for (const op of ops) op(ctx);                                           // השם והתוכן
  return c;
}

export async function recipeCards(photo: string, d: Recipe, insetUrl?: string): Promise<{ cards: HTMLCanvasElement[]; ok: boolean }> { // כרטיס אחד, או שניים כשהמתכון ארוך
  await brandFonts();
  const [img, logo, inset] = await Promise.all([loadImg(photo), loadImg(`${BASE}brand-logo.png`), insetUrl ? loadImg(insetUrl) : null]); // + הצלחת הקטנה (לא חובה)
  const ctx = document.createElement('canvas').getContext('2d')!;          // קנבס למדידה בלבד
  for (const ph of PHOTO_HS) for (const L of LEVELS) {                   // הכי גדול שנכנס: קודם כתב קטן יותר, ואז תמונה נמוכה יותר
    const lay = recipeLayout(ctx, d, 'single', L, ph);                     // מודדים
    if (lay.ok) return { cards: [drawRecipe(img, logo, d, 'single', lay.ops, ph, inset)], ok: true }; // נכנס – כרטיס אחד
  }
  const ph = PHOTO_HS[PHOTO_HS.length - 1], lay = recipeLayout(ctx, d, 'single', LEVELS[LEVELS.length - 1], ph); // לא נכנס גם בקטן ביותר
  return { cards: [drawRecipe(img, logo, d, 'single', lay.ops, ph, inset)], ok: false }; // עדיין כרטיס אחד, עם הודעה לקצר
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
