// חיבור למסד הנתונים (Supabase). קובץ אחד שכל האפליקציה משתמשת בו.
// הספרייה עצמה גדולה (כ-53KB בדחיסה), והקהל לא צריך אותה כדי לראות תוכן (הקריאות שלו עוברות ב-rest.ts).
// לכן `supabase` כאן הוא "נציג": הוא נראה בדיוק כמו החיבור האמיתי, אבל טוען את הספרייה רק בפעם הראשונה שבאמת משתמשים בו
// (צוות מחובר, כניסה, שליחת טופס, ניהול). כל שימוש חייב להיגמר ב-await / then – כך זה בכל הקוד היום.
// חריגים מטופלים ידנית: onAuthStateChange (מחזיר מנוי מיד) ו-getSession (לקהל עונה "לא מחובר" בלי לטעון כלום).
import type { EmailOtpType, SupabaseClient } from '@supabase/supabase-js'; // רק תיאורי סוגים – לא נכנס לקוד שנשלח לטלפון

type Real = SupabaseClient;                                       // החיבור האמיתי
type Fn = (...a: unknown[]) => unknown;                           // פונקציה כלשהי
type Step = { p: PropertyKey } | { a: unknown[] };                // צעד בשרשרת: גישה לשם (‎.from) או קריאה (‎('items'))
type AuthCb = Parameters<Real['auth']['onAuthStateChange']>[0];   // מאזין לכניסה/יציאה
type Listener = { cb: AuthCb; off?: () => void; dead?: boolean }; // מאזין שממתין לספרייה

let loading: Promise<Real> | null = null;                         // הטעינה (פעם אחת לכל הדף)
const listeners = new Set<Listener>();                            // מאזינים שנרשמו לפני שהספרייה נטענה

function attach(c: Real, l: Listener) {                           // מחבר מאזין לחיבור האמיתי
  if (l.dead || l.off) return;                                    // כבר בוטל / כבר מחובר
  const { data } = c.auth.onAuthStateChange(l.cb);                // נרשם באמת
  l.off = () => data.subscription.unsubscribe();                  // ושומר איך לבטל
}

export function loadSupabase(): Promise<Real> {                   // טוען את הספרייה (פעם אחת) ומחזיר את החיבור
  loading ??= import('./supabase-client').then(({ client }) => {  // קובץ נפרד = נטען רק עכשיו
    listeners.forEach((l) => attach(client, l));                  // קודם מחברים מאזינים – כדי שלא יפספסו כניסה
    return client;
  }, (e) => { loading = null; throw e; });                        // נכשל (אין רשת) – ננסה שוב בפעם הבאה
  return loading;
}

export function hasStoredSession(): boolean {                     // יש בטלפון התחברות שמורה של צוות?
  try { return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token')); } // כאן Supabase שומר אותה
  catch { return false; }                                         // זיכרון חסום – כמו קהל
}

function needsClient(): boolean {                                 // האם חייבים את הספרייה כבר בפתיחה
  return hasStoredSession() || /[?&](code|t)=/.test(location.search); // צוות מחובר, או חזרה מקישור כניסה
}

function chain(steps: Step[]): unknown {                          // "מקליט" את השרשרת: supabase.from('x').select().eq()...
  return new Proxy(() => {}, {
    get(_t, p) {
      if (p === 'then' || p === 'catch' || p === 'finally') {     // מישהו מחכה לתוצאה → עכשיו מריצים באמת
        const run = replay(steps);                                // טוענים ומריצים את מה שהוקלט
        return (run[p] as Fn).bind(run);                          // ומחזירים את ההמתנה עצמה
      }
      return chain([...steps, { p }]);                            // עוד שם בשרשרת
    },
    apply(_t, _this, a: unknown[]) { return chain([...steps, { a }]); }, // עוד קריאה בשרשרת
  });
}

async function replay(steps: Step[]): Promise<unknown> {          // מריץ את השרשרת על החיבור האמיתי
  let cur: unknown = await loadSupabase();                        // החיבור
  let self: unknown;                                              // ה"בעלים" של הפונקציה (this)
  for (const s of steps) {
    if ('p' in s) { self = cur; cur = (cur as Record<PropertyKey, unknown>)[s.p]; } // ‎.שם
    else { cur = (cur as Fn).apply(self, s.a); self = undefined; }                  // ‎(קריאה)
  }
  return cur;                                                     // שאילתה/הבטחה – ה-await של הקורא מריץ אותה
}

const lazyAuth = {                                                // שתי פעולות שעונות בלי לטעון את הספרייה
  onAuthStateChange(cb: AuthCb) {                                 // הרשמה לכניסה/יציאה – מיידית
    const l: Listener = { cb };                                   // המאזין
    listeners.add(l);                                             // יחובר כשהספרייה תיטען
    loading?.then((c) => attach(c, l), () => {});                 // כבר נטענת/נטענה – מחברים עכשיו
    return { data: { subscription: { id: 'lazy', callback: cb, unsubscribe() { l.dead = true; listeners.delete(l); l.off?.(); } } } }; // ביטול
  },
  getSession() {                                                  // "מחוברים?"
    if (loading || needsClient()) return loadSupabase().then((c) => c.auth.getSession()); // צוות – התשובה האמיתית
    return Promise.resolve({ data: { session: null }, error: null }); // קהל – לא מחובר, בלי להוריד 53KB
  },
};

const authProxy = new Proxy(chain([{ p: 'auth' }]) as object, {   // supabase.auth – עם שני החריגים
  get: (t, p) => (Object.prototype.hasOwnProperty.call(lazyAuth, p) ? lazyAuth[p as keyof typeof lazyAuth] : (t as Record<PropertyKey, unknown>)[p]),
});

export const supabase = new Proxy(chain([]) as object, {          // הנציג שכל האפליקציה מייבאת
  get: (t, p) => (p === 'auth' ? authProxy : (t as Record<PropertyKey, unknown>)[p]),
}) as Real;

// כניסה מקישור בוואטסאפ (נוצר במסך "צוות"): ‎?t=...&ty=...  → מאמתים פעם אחת ומנקים את הכתובת.
// מחזיר הודעת שגיאה בעברית (אם הקישור ישן / כבר שומש), או null.
export const cameFromLink = new URLSearchParams(location.search).has('t'); // נפתחנו מקישור כניסה?
export const linkLogin: Promise<string | null> = (async () => {
  const q = new URLSearchParams(location.search);                 // מה יש בכתובת
  const t = q.get('t'), ty = q.get('ty');                         // האסימון וסוגו
  if (!t || !ty) return null;                                     // לא הגענו מקישור כזה
  const ready = loadSupabase();                                   // מתחילים לטעון את הספרייה (לפני ניקוי הכתובת)
  history.replaceState(null, '', location.pathname + location.hash); // מוחקים מהכתובת מיד (חד-פעמי, שלא יישאר בהיסטוריה)
  const { error } = await (await ready).auth.verifyOtp({ token_hash: t, type: ty as EmailOtpType }); // נכנסים
  return error ? 'קישור הכניסה כבר שומש או שעבר זמנו. בקשו קישור חדש' : null;
})().catch(() => 'אין חיבור כרגע. נסו לפתוח את הקישור שוב');      // הספרייה לא נטענה (אין רשת)

if (location.search.includes('code=')) {                         // חזרנו מקישור במייל:
  loadSupabase().then((c) => c.auth.getSession()).finally(() => { // הספרייה קולטת את הקוד לבד; אחרי שנקלט –
    history.replaceState(null, '', location.pathname + location.hash); // מנקים את הקוד מהכתובת (שלא יישאר בהיסטוריה)
  }).catch(() => {});                                            // אין רשת – לא מפילים את הדף
}
