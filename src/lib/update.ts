// עדכון גרסה שקט: כשעולה גרסה חדשה, האפליקציה עוברת אליה בלי שהמסך "יקפוץ" מתחת לידיים.
// הכלל: לא מרעננים אף פעם באמצע מסך. מחליפים גרסה רק ברגע טבעי –
//   1. כשעוברים ממסך למסך (הטעינה מחדש נראית כמו מעבר רגיל), או
//   2. כשחוזרים לאפליקציה אחרי שהייתה ברקע כמה דקות (נראה כמו פתיחה רגילה).
// ואף פעם לא כשמקלידים, כשיש טופס מלא, כשקובץ עולה / נשמר, כשסרטון מתנגן או כשחלון פתוח.
// הגנה מלולאה: לכל גרסה מרעננים פעם אחת בלבד, ולא יותר מפעם בדקה.

const MARK = 'nm2:autoReload';                                    // מה זוכרים בין רענון לרענון (באותו ביקור)
const MIN_GAP = 60_000;                                           // לא יותר מרענון אוטומטי אחד בדקה
const AWAY = 5 * 60_000;                                          // כמה זמן ברקע נחשב "חזרה לאפליקציה"
const SETTLE = 500;                                               // חצי שנייה אחרי שליחה עוד נחשבים "באמצע" (שמירה בכמה צעדים: בין צעד לצעד)
const SETTLE_UP = 3_000;                                          // ובהעלאת קובץ בחתיכות – 3 שניות (בין חתיכה לחתיכה, וניסיון חוזר)
const WORK = /^#\/(admin|publish|share|login)/;                   // מסכי עבודה (טפסים, העלאות) – לא מרעננים בהם בחזרה מהרקע

let work = 0;                                                     // כמה שליחות (שמירה / העלאה) בדרך עכשיו
let lastWork = 0;                                                 // מתי הסתיימה האחרונה
let lastUp = 0;                                                   // מתי הסתיימה חתיכת ההעלאה האחרונה
let target = '';                                                  // קובץ הקוד של הגרסה החדשה שמחכה (ריק = אין)
let hiddenAt = 0;                                                 // מתי האפליקציה ירדה לרקע
let screen = '';                                                  // המסך הנוכחי (בלי מה שאחרי ?)
let wired = false;                                                // כבר מאזינים לרגעים הטבעיים?

const done = () => { work = Math.max(0, work - 1); lastWork = Date.now(); }; // שליחה הסתיימה
const doneUp = () => { done(); lastUp = Date.now(); };            // חתיכת העלאה הסתיימה
const path = () => location.hash.split('?')[0];                   // המסך בלי פרמטרים (חיפוש וכו')

export function watchWork() {                                     // סופרים שליחות בדרך – כדי לא לרענן באמצע שמירה או העלאה
  const realFetch = window.fetch;                                 // הפונקציה המקורית של הדפדפן
  window.fetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) { // עוטפים אותה
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(); // סוג הבקשה
    if (method === 'GET' || method === 'HEAD') return realFetch.call(this, input, init); // קריאה בלבד – לא סופרים
    work++;                                                       // שליחה יצאה
    let p: Promise<Response>;
    try { p = realFetch.call(this, input, init) as Promise<Response>; } // שולחים כרגיל
    catch (e) { done(); throw e; }                                // נכשל מיד – לא נשארים "באמצע" לנצח
    p.then(done, done);                                           // הסתיימה (הצליחה או לא) – מורידים מהספירה
    return p;                                                     // התשובה עצמה – בלי שום שינוי
  } as typeof window.fetch;
  const realSend = XMLHttpRequest.prototype.send;                 // העלאת קבצים גדולים (בחתיכות) עוברת כאן
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    work++;                                                       // חתיכה יצאה
    this.addEventListener('loadend', doneUp, { once: true });     // הסתיימה / נכשלה / בוטלה
    try { realSend.call(this, body); }                            // שולחים כרגיל
    catch (e) { this.removeEventListener('loadend', doneUp); done(); throw e; } // נכשל מיד – מורידים מהספירה
  };
}

export function busy(): boolean {                                 // באמצע משהו? אם כן – לא נוגעים במסך
  const a = document.activeElement as HTMLElement | null;        // איפה הפוקוס
  if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true; // מקלידה / בוחרת
  if (work > 0 || Date.now() - lastWork < SETTLE || Date.now() - lastUp < SETTLE_UP) return true; // משהו נשמר או עולה עכשיו (או רגע אחרי)
  if ([...document.querySelectorAll<HTMLMediaElement>('video,audio')].some((m) => !m.paused && !m.ended)) return true; // סרטון / שמע מתנגן
  if (document.querySelector('[aria-modal="true"],dialog[open]')) return true; // חלון פתוח (עריכה, אישור, הגרלה)
  if (document.fullscreenElement) return true;                    // סרטון על מסך מלא
  for (const el of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea')) { // טופס שכבר מולא?
    if (el instanceof HTMLInputElement && el.type === 'file') { if (el.files?.length) return true; continue; } // נבחר קובץ
    if (el instanceof HTMLInputElement && /^(checkbox|radio|hidden|button|submit|reset|range|color|image)$/.test(el.type)) continue; // לא שדות כתיבה
    if (el.value.trim()) return true;                             // יש טקסט שהוקלד (או חיפוש פעיל) – לא מאבדים אותו
  }
  return false;                                                   // פנויה
}

function allowed(to: string): boolean {                           // מותר לרענן עכשיו בשביל הגרסה הזו? (מונע לולאה)
  try {
    const last = JSON.parse(sessionStorage.getItem(MARK) ?? 'null') as { to: string; at: number } | null; // הרענון האוטומטי הקודם
    if (last && (last.to === to || Date.now() - last.at < MIN_GAP)) return false; // כבר רעננו לגרסה הזו, או ממש עכשיו → לא שוב
    sessionStorage.setItem(MARK, JSON.stringify({ to, at: Date.now() })); // רושמים לפני הרענון
    return true;
  } catch { return false; }                                       // אין זיכרון (אי אפשר להבטיח "פעם אחת") → לא מרעננים לבד
}

function apply(): boolean {                                       // מנסים לעבור לגרסה החדשה. מחזיר האם רעננו
  if (!target || document.visibilityState !== 'visible' || busy() || !allowed(target)) return false; // אין עדכון / לא על המסך / באמצע משהו / כבר ניסינו
  target = '';                                                    // לא ננסה שוב בדף הזה
  location.reload();                                              // הגרסה החדשה כבר שמורה בטלפון – נטענת מיד
  return true;
}

function wire() {                                                 // מאזינים לרגעים הטבעיים (פעם אחת לדף)
  if (wired) return;
  wired = true; screen = path();                                  // המסך שבו אנחנו עכשיו
  addEventListener('hashchange', () => {                          // עברו מסך
    const now = path();
    if (now === screen) return;                                   // אותו מסך (רק פרמטר השתנה) – לא רגע טבעי
    screen = now;
    setTimeout(apply, 60);                                        // רגע קצר שהמסך הקודם ייסגר, ואז בודקים אם פנויה
  });
  document.addEventListener('visibilitychange', () => {           // ירדה לרקע / חזרה
    if (document.hidden) { hiddenAt = Date.now(); return; }       // יצאה – זוכרים מתי
    const away = hiddenAt ? Date.now() - hiddenAt : 0;            // כמה זמן הייתה ברקע
    hiddenAt = 0;
    if (away >= AWAY && !WORK.test(location.hash)) apply();       // חזרה אחרי כמה דקות, ולא במסך עבודה → כמו פתיחה רגילה
  });
}

export function updateReady(entry: string) {                      // ה-SW מודיע: "יש גרסה חדשה, וזה קובץ הקוד שלה"
  target = entry;                                                 // מחכה לרגע טבעי
  wire();                                                         // (לא מרעננים עכשיו – המסך לא קופץ באמצע)
}
