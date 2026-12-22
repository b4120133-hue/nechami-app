// ציור כרטיס מתבנית מאושרת (tpl-data.ts) בתוך הטלפון: ה-HTML של התבנית → תמונה (SVG עם foreignObject) → קנבס 1080×1920.
// הכול נטען מהאתר עצמו (גופנים, לוגו, תמונת ברירת מחדל) ומוטמע בתוך התמונה, כדי שהקנבס יישאר נקי ואפשר יהיה לשמור אותו.
import { TEMPLATES, TPL_BASE, type TplDef } from './tpl-data';          // התבניות עצמן

const BASE = import.meta.env.BASE_URL;                                     // הכתובת של האתר (GitHub Pages)
const cache = new Map<string, Promise<string>>();                          // קבצים שכבר הומרו (פעם אחת לכל קובץ)

function asData(blob: Blob): Promise<string> {                             // קובץ → data URL
  return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });
}
function load(path: string): Promise<string> {                             // קובץ מהאתר → data URL, עם זיכרון
  let p = cache.get(path);
  if (!p) {
    p = fetch(BASE + path).then((r) => { if (!r.ok) throw new Error('חסר קובץ של התבנית: ' + path); return r.blob(); }).then(asData);
    p.catch(() => cache.delete(path));                                     // נכשל → ננסה שוב בפעם הבאה
    cache.set(path, p);
  }
  return p;
}

export async function shrinkPhoto(f: File, max = 1400): Promise<string> {  // התמונה של נחמי → מוקטנת (שהכרטיס לא יהיה כבד)
  const url = URL.createObjectURL(f);
  try {
    const im = new Image(); im.src = url; await im.decode();               // נטענה
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)); // רק מקטינים, לא מגדילים
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);            // מציירים בגודל החדש
    return c.toDataURL('image/jpeg', 0.86);                                // JPG איכותי
  } finally { URL.revokeObjectURL(url); }
}

export function tplFor(cornerTitle: string): TplDef | undefined {          // איזו תבנית שייכת לפינה (לפי השם שלה)
  return TEMPLATES.find((t) => t.match.test(cornerTitle));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); // טקסט בטוח
const scope = (css: string) => css.replace(/html,body\{/g, '.root{').replace(/(^|[}\s])body\{/g, '$1.root{').replace(/:root\{/g, '.root{'); // body של התבנית → המסגרת שלנו

export async function tplCard(t: TplDef, vals: Record<string, string>, photo?: string | null): Promise<HTMLCanvasElement> {
  const [frank, heebo, logo, img] = await Promise.all([load('fonts/FrankRuhlLibre.ttf'), load('fonts/Heebo.ttf'), load('brand-logo.png'), photo ? Promise.resolve(photo) : load(`tpl/${t.id}.jpg`)]); // הכול מוטמע
  const fonts = `@font-face{font-family:"Frank";src:url("${frank}");font-weight:300 900}@font-face{font-family:"Heebo";src:url("${heebo}");font-weight:100 900}`; // הגופנים של התבנית
  const html = t.html.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {        // ממלאים את השדות
    if (k === 'IMG') return img; if (k === 'LOGO') return logo;           // תמונה ולוגו
    const f = t.fields.find((x) => x.k === k), v = (vals[k] ?? '').trim(); // הערך שנחמי כתבה
    return v ? esc(v).replace(/\n/g, '<br>') : f?.opt ? '' : `[${esc(f?.hint ?? '')}]`; // ריק → הרמז בסוגריים (רואים מה חסר)
  });
  const body = html.replace(/<div><small><\/small><\/div>/g, '');      // שורה שכולה לא מולאה (לא חובה) – לא מציגים
  const doc = document.implementation.createHTMLDocument('');             // מסמך צדדי, כדי לקבל XHTML תקין
  const root = doc.createElement('div'); root.className = 'root';
  root.innerHTML = `<style>${fonts}${scope(TPL_BASE)}${scope(t.css).replace(/\{\{IMG\}\}/g, img)}.root{position:relative;width:1080px;height:1920px;overflow:hidden;direction:rtl}</style>${body}`;
  const xhtml = new XMLSerializer().serializeToString(root);              // עם xmlns, תגיות סגורות
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><foreignObject width="1080" height="1920">${xhtml}</foreignObject></svg>`;
  const im = new Image(); im.width = 1080; im.height = 1920;
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);  // data URL (לא blob) – כך הקנבס לא "נגוע"
  await im.decode();                                                       // נטענה
  await new Promise((r) => setTimeout(r, 120));                            // רגע לגופנים שבתוך התמונה
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const ctx = c.getContext('2d')!; ctx.drawImage(im, 0, 0);                // מציירים
  await new Promise((r) => setTimeout(r, 60)); ctx.drawImage(im, 0, 0);    // שוב – בכרום הציור הראשון לפעמים בלי הגופן
  return c;
}

export const missing = (t: TplDef, vals: Record<string, string>) => t.fields.filter((f) => !f.opt && !(vals[f.k] ?? '').trim()).map((f) => f.label); // מה עוד לא מולא
