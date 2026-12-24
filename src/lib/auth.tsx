// מי מחובר: קהל (לא מחובר), נחמי (מנהלת) או עורך. כל מסך שואל מכאן – לא מהמסד ישירות.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'; // כלים של React
import type { Session } from '@supabase/supabase-js';                       // תיאור "חיבור" של Supabase
import { forgetAll } from './memory';                                      // הזיכרון של מסכי הצוות
import { supabase } from './supabase';                                      // החיבור למסד

export type Role = 'admin' | 'editor' | null;                                // מנהלת / עורך / קהל

interface AuthState {
  session: Session | null;                                                  // החיבור (ריק = קהל)
  role: Role;                                                               // התפקיד בצוות
  name: string | null;                                                      // השם שמוצג
  canCrm: boolean;                                                          // גישה לניהול הלקוחות (נחמי תמיד)
  ready: boolean;                                                           // האם כבר בדקנו
  asPublic: boolean;                                                        // "לראות כמו הקהל" פעיל?
  setAsPublic: (v: boolean) => void;                                        // הדלקה/כיבוי של "כמו הקהל"
  signOut: () => Promise<void>;                                             // יציאה
}

const Ctx = createContext<AuthState | null>(null);                          // "צינור" שמעביר את המידע לכל המסכים
const AS_PUBLIC_KEY = 'nm2:asPublic';                                       // איפה נשמרת הבחירה "כמו הקהל"

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);             // החיבור הנוכחי
  const [checked, setChecked] = useState(false);                            // האם כבר בדקנו אם מחוברים
  const [staff, setStaff] = useState<{ uid: string; role: Role; name: string | null; crm: boolean } | null>(null); // התפקיד (ולמי הוא שייך)
  const [asPublic, setAsPublicState] = useState(() => localStorage.getItem(AS_PUBLIC_KEY) === '1'); // נזכר בבחירה הקודמת

  useEffect(() => {                                                         // פעם אחת בפתיחה:
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setChecked(true); }); // האם כבר מחוברים?
    const { data } = supabase.auth.onAuthStateChange((_e, s) =>              // מאזינים לכניסה/יציאה
      setSession((old) => (old?.access_token === s?.access_token && old?.user.id === s?.user.id ? old : s))); // אותה כניסה בדיוק (Supabase מודיע שוב בכל חזרה לאפליקציה) → לא מציירים את כל המסכים מחדש סתם
    return () => data.subscription.unsubscribe();                           // מפסיקים להאזין ביציאה
  }, []);

  useEffect(() => {                                                         // כשמישהו מתחבר:
    if (!session) return;                                                   // לא מחובר = קהל, אין מה לבדוק
    let alive = true;                                                       // מגן מעדכון מאוחר
    const uid = session.user.id;                                            // מי זה
    const key = 'nm2:staff:' + uid;                                         // התשובה האחרונה (לפתיחה בלי רשת)
    forgetAll();                                                            // מישהו נכנס → לא משאירים נתונים של מי שהיה כאן קודם
    let timer: ReturnType<typeof setTimeout> | undefined;                   // ניסיון חוזר
    const load = (wait: number) => {
      supabase.from('staff').select('role,display_name,can_crm').eq('user_id', uid).maybeSingle() // מה התפקיד שלי?
        .then(({ data, error }) => {
          if (!alive) return;
          if (error) {                                                      // תקלה (בלי רשת וכו') – לא "לא בצוות"!
            try { const c = localStorage.getItem(key); if (c) setStaff(JSON.parse(c)); } catch { /* אין */ } // בינתיים – מה שידענו
            timer = setTimeout(() => load(Math.min(wait * 2, 30000)), wait);  // ומנסים שוב (3, 6, 12… עד 30 שניות)
            return;
          }
          const s = { uid, role: (data?.role as Role) ?? null, name: data?.display_name ?? null, crm: data?.role === 'admin' || !!data?.can_crm }; // לא ברשימה = כמו קהל
          setStaff(s);
          try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* לא קריטי */ }
        });
    };
    try { const c = JSON.parse(localStorage.getItem(key) ?? 'null'); if (c?.role) setStaff(c); } catch { /* אין */ } // מה שידענו – מיד, בלי לחכות לרשת (ההרשאה האמיתית נבדקת במסד)
    load(3000);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id]);                                                  // רק כשמתחלף אדם (לא בכל חידוש אוטומטי של הכניסה)

  const mine = session && staff?.uid === session.user.id ? staff : null;    // התפקיד רק אם הוא של המחובר הנוכחי
  const ready = checked && (!session || !!mine);                            // סיימנו לבדוק הכול

  const setAsPublic = (v: boolean) => {                                     // מחליפים מצב "כמו הקהל"
    setAsPublicState(v);                                                    // מעדכנים מסך
    try { localStorage.setItem(AS_PUBLIC_KEY, v ? '1' : '0'); } catch { /* לא קריטי */ } // ונזכרים בפעם הבאה
  };

  const signOut = async () => {                                             // יציאה מהחשבון
    const uid = session?.user.id;                                           // מי יוצא
    await supabase.auth.signOut(); setAsPublic(false); forgetAll();         // יוצאים ושוכחים הכול
    try { if (uid) localStorage.removeItem('nm2:staff:' + uid); } catch { /* אין */ } // שוכחים את התפקיד שנשמר
    try { indexedDB.deleteDatabase('nechami-crm-sb'); } catch { /* אין */ } // מוחקים את העותק של הלקוחות מהטלפון
  };

  return (
    <Ctx.Provider value={{ session, role: mine?.role ?? null, name: mine?.name ?? null, canCrm: !!mine?.crm, ready, asPublic, setAsPublic, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {                                                 // כל מסך: const { role } = useAuth()
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth מחוץ ל-AuthProvider');                   // הגנה מטעות בקוד
  return v;
}
