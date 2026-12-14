// ציור פוסטר "זמני שבת" לסטטוס (1080×1920) בטלפון עצמו – בלי שרת ובלי ספרייה. הצבעים והגופנים של האפליקציה (סגול וזהב).
// הלוגו של נחמי: הקובץ המקורי, שלם, בלי שינוי צבע או חיתוך – רק ממוקם למעלה.
import type { ShabbatTimes } from './shabbat';                               // הנתונים

export const W = 1080, H = 1920;                                                     // גודל סטטוס בוואטסאפ
export const C = { purple: '#3b1a63', deep: '#2a1049', card: '#46207a', gold: '#d4a94a', goldSoft: '#f0d58f', cream: '#f4efe6', muted: '#cbbbe0' }; // מ-styles.css
export const SERIF = '"Frank Ruhl Libre", serif', SANS = '"Heebo", system-ui, sans-serif'; // הגופנים של האפליקציה

export function loadImage(src: string): Promise<HTMLImageElement> {                  // טעינת הלוגו
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('הלוגו לא נטען')); i.src = src; });
}
export function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { // מלבן מעוגל
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export async function drawShabbatPoster(t: ShabbatTimes, logoUrl: string): Promise<Blob> {
  const sample = 'שבת שלום פרשת 0123456789:'; // כדי שהגופנים ייטענו גם בעברית לפני הציור
  await Promise.all([`900 100px ${SERIF}`, `700 56px ${SERIF}`, `400 32px ${SANS}`, `500 48px ${SANS}`, `700 30px ${SANS}`]
    .map((f) => document.fonts.load(f, sample).catch(() => []))); await document.fonts.ready; // לא נטען → גופן גיבוי (לא נופלים)
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;   // משטח הציור
  const ctx = cv.getContext('2d')!; ctx.direction = 'rtl';                    // עברית מימין לשמאל

  const logo = await loadImage(logoUrl);                                      // הלוגו המקורי
  const probe = document.createElement('canvas').getContext('2d')!; probe.drawImage(logo, 0, 0); // קוראים את צבע הרקע שבתוך קובץ הלוגו
  const [r, g, b] = probe.getImageData(3, 3, 1, 1).data; const top0 = `rgb(${r},${g},${b})`; // הפינה של הלוגו
  const bg = ctx.createLinearGradient(0, 0, 0, H);                            // הרקע מתחיל בדיוק בצבע הלוגו → בלי "ריבוע" סביבו (הלוגו עצמו לא משתנה)
  bg.addColorStop(0, top0); bg.addColorStop(0.24, top0); bg.addColorStop(0.55, C.purple); bg.addColorStop(1, C.deep);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const L = 300; ctx.drawImage(logo, (W - L) / 2, 70, L, L);                  // בגודל המקורי (300), באמצע למעלה

  const rt = t.cities.some((c) => c.rt);                                      // יש עמודת ר"ת?
  const n = t.cities.length;                                                  // כמה ערים
  const fs = n > 8 ? 40 : 48, rowH = n > 8 ? 70 : 88;                         // הרבה ערים → קטן יותר
  const hasNotes = t.notes.length > 0;
  const cardH = 60 + 110 + (t.parasha ? 72 : 0) + 56 + 40 + 56 + n * rowH + (hasNotes ? 70 : 0) + 60 + 40; // גובה הכרטיס לפי התוכן
  const top = 430 + Math.max(0, (1440 - cardH) / 3), x = 70, w = W - 140;     // הכרטיס קרוב ללוגו (שליש מהמקום הפנוי למעלה)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 44; ctx.shadowOffsetY = 24;
  round(ctx, x, top, w, cardH, 30); ctx.fillStyle = C.card; ctx.fill(); ctx.restore(); // הכרטיס
  round(ctx, x + 16, top + 16, w - 32, cardH - 32, 20); ctx.strokeStyle = C.gold; ctx.globalAlpha = .55; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1; // מסגרת זהב דקה

  let y = top + 60;                                                           // מתחילים מלמעלה
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = C.goldSoft; ctx.font = `900 100px ${SERIF}`; ctx.fillText('שבת שלום', W / 2, y); y += 110; // כותרת
  if (t.parasha) { ctx.fillStyle = C.cream; ctx.font = `700 56px ${SERIF}`; ctx.fillText(t.parasha, W / 2, y); y += 72; } // פרשת השבוע
  ctx.fillStyle = C.muted; ctx.font = `400 32px ${SANS}`; ctx.fillText(`${t.hebrew} · ⁦${t.gregorian}⁩`, W / 2, y); y += 56; // תאריך עברי ולועזי
  y += 40;

  const right = x + w - 70, left = x + 70;                                    // שוליים פנימיים
  const cols = rt ? [left + 70, left + 260, left + 450] : [left + 120, left + 380]; // מרכזי עמודות הזמנים (משמאל)
  const cityMax = right - (cols[cols.length - 1] + 90);                        // הרוחב שנשאר לשם העיר
  const head = rt ? ['ר״ת', 'צאת שבת', 'כניסת שבת'] : ['צאת שבת', 'כניסת שבת']; // כותרות (משמאל לימין)
  ctx.fillStyle = C.gold; ctx.font = `700 30px ${SANS}`;
  head.forEach((h, i) => ctx.fillText(h, cols[i], y));                         // כותרות העמודות
  y += 50; ctx.fillStyle = C.gold; ctx.fillRect(left, y, right - left, 3); y += 6; // קו זהב

  t.cities.forEach((c) => {                                                   // שורה לכל עיר
    const mid = y + (rowH - fs) / 2;
    ctx.fillStyle = C.cream; ctx.font = `500 ${fs}px ${SANS}`;
    let cf = fs; while (cf > 28 && ctx.measureText(c.city).width > cityMax) { cf -= 2; ctx.font = `500 ${cf}px ${SANS}`; } // שם ארוך → קטן יותר, לא עולה על השעות
    ctx.textAlign = 'right'; ctx.fillText(c.city, right, mid + (fs - cf) / 2); // שם העיר – מימין
    ctx.font = `500 ${fs}px ${SANS}`;                                          // השעות – בגודל הרגיל
    ctx.textAlign = 'center'; ctx.direction = 'ltr';                          // שעות – משמאל לימין
    const times = rt ? [c.rt ?? '', c.havdalah, c.candles] : [c.havdalah, c.candles];
    times.forEach((tm, i) => ctx.fillText(tm, cols[i], mid));
    ctx.direction = 'rtl';
    y += rowH; ctx.fillStyle = 'rgba(240,213,143,.25)'; ctx.fillRect(left, y - 1, right - left, 1.5); // קו דק בין שורות
  });

  if (hasNotes) { y += 26; ctx.fillStyle = C.goldSoft; ctx.font = `500 34px ${SANS}`; ctx.fillText(t.notes.join(' · '), W / 2, y); y += 44; } // ראש חודש / מברכים
  y += 34; ctx.fillStyle = C.muted; ctx.globalAlpha = .75; ctx.font = `400 22px ${SANS}`;
  ctx.fillText('זמנים: Hebcal.com · צאת הכוכבים' + (rt ? ' · ר״ת 72 דק׳' : ''), W / 2, y); ctx.globalAlpha = 1; // ציון המקור (חובה ברישיון)

  return new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error('לא הצלחנו ליצור את התמונה'))), 'image/png')); // PNG
}
