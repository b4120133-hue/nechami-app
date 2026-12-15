// הגשר בין הסטודיו של יודי (nechami-studio) לבין הכניסה של האפליקציה.
// הסטודיו המקורי ננעל בחשבון גוגל של נחמי או של יודי. כאן הוא נפתח לפי כניסת הצוות של האפליקציה (Supabase + טבלת staff),
// כמו ניהול הלקוחות (src/crm/bridge.ts). הקוד של יודי לא משתנה – scripts/import_studio.py רק מחבר אותו לכאן.
// לא מגדירים כאן window.claude: הסטודיו בודק window.claude.use("sample") ובלעדיו פשוט מדלג על התכונה הזו.
import { supabase } from '../lib/supabase';                                // אותו חיבור ואותה התחברות כמו באפליקציה הראשית
import { afterOpen, installGoogleFree } from './google-free';              // שלב ב: דרייב/גיליונות/טפסים של גוגל → Supabase
import { installCloudTr } from './cloud-tr';                             // תמלול בענן דרך השרת (בלי קוד אישי)
import { installInbox } from './inbox';                                   // בקשות/אישורים לקלוד של יודי → התיבה שלנו (גם המייל, בתקופת המעבר)

type Role = 'admin' | 'editor';                                            // מי מותר בסטודיו: נחמי (מנהלת) ועורכים
type Staff = { uid: string; role: Role; name: string | null };             // מה שהסטודיו מקבל (lockState / isAdmin)
const LAST = 'studio_staff';                                               // התפקיד האחרון שאומת בטלפון הזה (לפתיחה בלי רשת)

function lastKnown(uid: string): Staff | null {                            // התפקיד האחרון שאומת – רק אם זה אותו אדם
  try {
    const s = JSON.parse(localStorage.getItem(LAST) || 'null') as Staff | null; // קוראים מהטלפון
    return s && s.uid === uid && (s.role === 'admin' || s.role === 'editor') ? s : null; // אדם אחר / ערך זר → לא
  } catch { return null; }                                                 // זיכרון חסום או פגום
}

function open(s: Staff) {                                                  // יש גישה → מציגים את הסטודיו
  window.__studioStaff = s;                                                // lockState() ו-isAdmin() של יודי קוראים מכאן
  try { localStorage.setItem(LAST, JSON.stringify(s)); } catch { /* לא קריטי */ } // לפעם הבאה בלי רשת
  document.documentElement.classList.remove('stWait');                    // מסירים את ההסתרה שהוספנו ב-head
  try { afterOpen(); } catch { /* תקלה כאן לא חוסמת את הסטודיו */ }
  installCloudTr();                                                        // יש מפתח בשרת → תמלול בענן        // סנכרון משימות, מונים, מסכים שעברו לאפליקציה
}

function block(msg: string, withLogin: boolean) {                          // אין גישה → מסך ברור מעל הכול (כמו בלקוחות)
  window.__studioStaff = null;                                             // שום דבר לא נחשב "מחובר"
  try { localStorage.removeItem(LAST); } catch { /* אין */ }               // לא זוכרים תפקיד ישן
  const el = document.createElement('div');                                // המסך המכסה
  el.id = 'stBlock';                                                       // מזהה (לבדיקות)
  el.setAttribute('role', 'alert');                                        // קורא מסך מכריז על ההודעה
  el.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;visibility:visible;display:grid;place-items:center;padding:24px;background:#1c0a33;color:#f6f0e4;font:500 18px Heebo,sans-serif;text-align:center'); // מעל המנעול של גוגל ומעל חלון המנהל
  el.innerHTML = `<div><p style="margin:0 0 18px">${msg}</p>${withLogin    // ההודעה + כפתור
    ? '<a href="../#/login" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#c9a24a;color:#1c0a33;font-weight:800;text-decoration:none">כניסת צוות</a>'
    : '<a href="../#/" style="color:#f3dc92">חזרה לאפליקציה</a>'}</div>`;
  document.body.appendChild(el);                                           // מציגים
  document.documentElement.classList.remove('stWait');                    // מבטלים את ההסתרה (המסך המכסה כבר למעלה)
}

async function start() {                                                   // הבדיקה: מחובר? בצוות?
  const { data: s } = await supabase.auth.getSession();                    // יש כניסה שמורה בטלפון?
  if (!s.session) { block('הסטודיו פתוח רק לצוות. צריך להתחבר קודם', true); return; } // אורח → לכניסת הצוות
  const uid = s.session.user.id;                                           // מי מחובר
  const { data: me, error } = await supabase.from('staff').select('role,display_name').eq('user_id', uid).maybeSingle(); // מה התפקיד שלו?
  if (error) {                                                             // המסד לא ענה (בדרך כלל: אין רשת)
    const last = lastKnown(uid);                                           // אומת כבר בטלפון הזה?
    if (last) { open(last); return; }                                      // כן → פותחים (הסטודיו עצמו ממילא צריך רשת לרוב הפעולות)
    block('אין חיבור לאינטרנט. מתחברים ונכנסים שוב', false); return;     // לא → לא פותחים
  }
  if (!me || (me.role !== 'admin' && me.role !== 'editor')) { block('אין לך גישה לסטודיו. נחמי יכולה לתת גישה', false); return; } // לא בצוות
  open({ uid, role: me.role as Role, name: (me.display_name as string | null) ?? null }); // בצוות → פותחים
}

declare global {                                                           // המשתנה שהקובץ של יודי קורא
  interface Window { __studioStaff: Staff | null }
}

installGoogleFree();                                                       // מיד – לפני שאפשר ללחוץ על משהו (הדף עוד מוסתר)
installInbox();                                                            // כל "מייל" לקלוד נשמר גם בתיבה
start().catch(() => block('לא הצלחתי לבדוק את הכניסה. מרעננים את הדף', false)); // תקלה לא צפויה → לא פותחים, ומסבירים
