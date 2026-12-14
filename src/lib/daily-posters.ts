// ציור הדף היומי לסטטוס (1080×1920): תחזית מזג האוויר עם נחמית. אותו עיצוב כמו פוסטר השבת.
import { C, H, loadImage, round, SANS, SERIF, W } from './shabbat-poster';
import { gregorian, hebrewDate } from './shabbat';
import { dayName, type Forecast, type Sky } from './weather';

type Ctx = CanvasRenderingContext2D;
async function base(logoUrl: string): Promise<[HTMLCanvasElement, Ctx]> {   // רקע + הלוגו המקורי, שלם
  const sample = 'תחזית מזג האוויר 0123456789:°';
  await Promise.all([`900 92px ${SERIF}`, `700 46px ${SERIF}`, `400 32px ${SANS}`, `500 48px ${SANS}`, `700 30px ${SANS}`].map((f) => document.fonts.load(f, sample).catch(() => []))); await document.fonts.ready;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d')!; ctx.direction = 'rtl';
  const logo = await loadImage(logoUrl), probe = document.createElement('canvas').getContext('2d')!; probe.drawImage(logo, 0, 0);
  const [r, g, b] = probe.getImageData(3, 3, 1, 1).data, top = `rgb(${r},${g},${b})`;                     // צבע הרקע של הלוגו → בלי ריבוע סביבו
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, top); bg.addColorStop(.2, top); bg.addColorStop(.55, C.purple); bg.addColorStop(1, C.deep);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.drawImage(logo, (W - 240) / 2, 60, 240, 240);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  return [cv, ctx];
}
function head(ctx: Ctx, title: string, date: string, y: number) {           // כותרת, יום ותאריך
  ctx.fillStyle = C.goldSoft; ctx.font = `900 92px ${SERIF}`; ctx.fillText(title, W / 2, y);
  ctx.fillStyle = C.cream; ctx.font = `700 46px ${SERIF}`; ctx.fillText(`${dayName(date)} · ${hebrewDate(date)} · ⁦${gregorian(date)}⁩`, W / 2, y + 118);
}
function card(ctx: Ctx, y: number, h: number) {                             // כרטיס עם מסגרת זהב
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 44; ctx.shadowOffsetY = 24; round(ctx, 70, y, W - 140, h, 30); ctx.fillStyle = C.card; ctx.fill(); ctx.restore();
  round(ctx, 84, y + 14, W - 168, h - 28, 20); ctx.strokeStyle = C.gold; ctx.globalAlpha = .55; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
}
const done = (cv: HTMLCanvasElement): Promise<Blob> => new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error('לא הצלחנו ליצור את התמונה'))), 'image/jpeg', .93));

function cloud(ctx: Ctx, x: number, y: number, s: number, color: string) {  // ענן: שלושה עיגולים ובסיס
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x - s * .42, y + s * .12, s * .3, 0, 7); ctx.arc(x, y - s * .12, s * .42, 0, 7); ctx.arc(x + s * .44, y + s * .1, s * .32, 0, 7); ctx.fill();
  round(ctx, x - s * .72, y + s * .04, s * 1.46, s * .39, s * .19); ctx.fill();
}
function sun(ctx: Ctx, x: number, y: number, r: number) {                   // שמש עם קרניים
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = '#ffd45e'; ctx.lineWidth = r * .16; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(r * 1.3, 0); ctx.lineTo(r * 1.65, 0); ctx.stroke(); }
  ctx.fillStyle = '#ffd45e'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore();
}
function icon(ctx: Ctx, sky: Sky, x: number, y: number) {                   // ציור קטן לפי מצב השמיים (מצויר ולא אימוג'י – נראה אותו דבר בכל טלפון)
  ctx.save(); ctx.lineCap = 'round';
  const lines = (n: number, color: string, f: (i: number) => void) => { ctx.strokeStyle = color; ctx.lineWidth = 6; for (let i = 0; i < n; i++) { ctx.beginPath(); f(i); ctx.stroke(); } };
  if (sky === 'sun') sun(ctx, x, y, 24);
  if (sky === 'part') { sun(ctx, x + 20, y - 14, 17); cloud(ctx, x - 6, y + 10, 42, '#f4efe6'); }
  if (sky === 'cloud') cloud(ctx, x, y, 48, '#d9d0e6');
  if (sky === 'rain' || sky === 'storm' || sky === 'snow') cloud(ctx, x, y - 12, 46, sky === 'storm' ? '#a99bc0' : '#d9d0e6');
  if (sky === 'rain') lines(3, '#7cc4ff', (i) => { ctx.moveTo(x - 18 + i * 20, y + 18); ctx.lineTo(x - 25 + i * 20, y + 34); });
  if (sky === 'storm') { ctx.fillStyle = '#ffd45e'; ctx.beginPath(); ctx.moveTo(x + 6, y + 6); ctx.lineTo(x - 14, y + 28); ctx.lineTo(x, y + 28); ctx.lineTo(x - 8, y + 46); ctx.lineTo(x + 16, y + 20); ctx.lineTo(x + 3, y + 20); ctx.closePath(); ctx.fill(); }
  if (sky === 'snow') { ctx.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x - 20 + i * 20, y + 26 + (i % 2) * 9, 5, 0, 7); ctx.fill(); } }
  if (sky === 'haze' || sky === 'wind') lines(3, sky === 'haze' ? '#e3c894' : '#cfe3f5', (i) => { ctx.moveTo(x - 34 + i * 6, y - 18 + i * 18); ctx.lineTo(x + 30 - (i % 2) * 14, y - 18 + i * 18); });
  ctx.restore();
}

export async function drawWeather(f: Forecast, logoUrl: string, nechamitUrl: string): Promise<Blob> {
  const [cv, ctx] = await base(logoUrl), n = f.cities.length, rowH = Math.min(112, 860 / n), h = n * rowH + 60; // עד 12 ערים
  head(ctx, 'תחזית מזג האוויר', f.date, 325); card(ctx, 560, h);
  ctx.textBaseline = 'middle';
  f.cities.forEach((c, i) => {                                              // עיר · ציור · מצב · טמפרטורות
    const y = 590 + i * rowH + rowH / 2, fs = rowH > 80 ? 46 : 36;
    ctx.textAlign = 'right'; ctx.fillStyle = C.cream; ctx.font = `500 ${fs}px ${SANS}`; ctx.fillText(c.city, W - 120, y);
    icon(ctx, c.sky, 540, y);
    ctx.textAlign = 'center'; ctx.fillStyle = C.muted; ctx.font = `400 32px ${SANS}`; ctx.fillText(c.text, 385, y);
    ctx.save(); ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.font = `700 ${fs}px ${SANS}`; ctx.fillStyle = C.goldSoft; ctx.fillText(`${c.min}°–${c.max}°`, 116, y); ctx.restore();
    if (i < n - 1) { ctx.fillStyle = 'rgba(240,213,143,.25)'; ctx.fillRect(116, y + rowH / 2 - 1, W - 232, 1.5); }
  });
  const nm = await loadImage(nechamitUrl), R = 165, cx = W - 110 - R, cy = H - 150 - R + 30; // נחמית בפינה, בעיגול זהב
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip(); ctx.drawImage(nm, cx - R, cy - R, R * 2, R * 2); ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.strokeStyle = C.gold; ctx.lineWidth = 8; ctx.stroke();
  const bx = 90, bw = cx - R - 50 - bx, bh = 170, by = cy - bh / 2;          // הבועה שלה
  ctx.fillStyle = C.cream; round(ctx, bx, by, bw, bh, 40); ctx.fill(); ctx.beginPath(); ctx.moveTo(bx + bw - 4, cy - 22); ctx.lineTo(bx + bw + 34, cy); ctx.lineTo(bx + bw - 4, cy + 22); ctx.fill();
  let s = 52; ctx.font = `700 ${s}px ${SERIF}`; while (s > 30 && ctx.measureText(f.tip).width > bw - 60) { s -= 2; ctx.font = `700 ${s}px ${SERIF}`; } // המשפט תמיד נכנס בשורה
  ctx.textAlign = 'center'; ctx.fillStyle = C.deep; ctx.fillText(f.tip, bx + bw / 2, cy + 4);
  ctx.fillStyle = C.muted; ctx.globalAlpha = .8; ctx.font = `400 22px ${SANS}`; ctx.fillText('התחזית: השירות המטאורולוגי הישראלי', W / 2, H - 50); ctx.globalAlpha = 1; // ציון המקור
  return done(cv);
}
