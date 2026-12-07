// staff-link: יוצר "קישור כניסה" לאיש צוות, כדי לשלוח לו בוואטסאפ – בלי מייל ובלי סיסמה.
// רק מי שכבר בצוות יכול לבקש קישור, ורק למי שנמצא ברשימת ההזמנות (staff_invites).
// נחמי (מנהלת) יכולה לבקש קישור לכל אחד. עורך – לעצמו (טלפון נוסף), או למי שעוד לא נכנס אף פעם (הפעם הראשונה).
// הקישור חד-פעמי ופג תוך שעה. אחרי שנכנסים – נשארים מחוברים בטלפון.
import { createClient } from 'npm:@supabase/supabase-js@2';                  // הספרייה של Supabase

const APP = 'https://b4120133-hue.github.io/nechami-app/';                    // כתובת האפליקציה
const ALLOWED = [APP, 'http://localhost:5199/nechami-app/', 'http://localhost:5300/nechami-app/']; // לאן מותר לשלוח את הקישור
const cors = {                                                                // מותר לקרוא מהאפליקציה בדפדפן
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                  // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });  // בדיקה מקדימה של הדפדפן
  if (req.method !== 'POST') return out({ error: 'POST בלבד' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;                                  // נתונים שהשרת של Supabase נותן לבד
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); // מפתח השרת (לא יוצא החוצה)

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''); // מי מבקש
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who.user) return out({ error: 'צריך להתחבר' }, 401);
  const { data: me } = await admin.from('staff').select('role').eq('user_id', who.user.id).maybeSingle();
  if (!me) return out({ error: 'רק צוות יכול ליצור קישורי כניסה' }, 403);

  const body = await req.json().catch(() => ({}));                             // { email, back }
  const email = String(body.email ?? '').trim().toLowerCase();
  const back = ALLOWED.includes(body.back) ? body.back : APP;                 // לאן הקישור מחזיר (רק מהרשימה)
  const { data: inv } = await admin.from('staff_invites').select('email,role,display_name').eq('email', email).maybeSingle();
  if (!inv) return out({ error: 'האדם הזה לא ברשימת הצוות' }, 404);

  const self = who.user.email?.toLowerCase() === email;                       // קישור לעצמי (טלפון נוסף) – תמיד מותר
  if (me.role !== 'admin' && !self) {                                          // עורך מבקש קישור למישהו אחר:
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const u = list?.users.find((x) => x.email?.toLowerCase() === email);
    if (u?.last_sign_in_at) return out({ error: 'הוא כבר נכנס בעבר. קישור חדש בשבילו – רק מנחמי' }, 403); // רק בפעם הראשונה (שאף אחד לא ייכנס בשם אחר)
  }

  let link = await admin.auth.admin.generateLink({ type: 'magiclink', email }); // משתמש קיים → קישור כניסה
  if (link.error) link = await admin.auth.admin.generateLink({ type: 'invite', email }); // חדש → נפתח לו חשבון (והוא מצטרף לצוות לבד)
  if (link.error || !link.data.properties) return out({ error: 'לא הצלחנו ליצור קישור', detail: link.error?.message }, 500); // הסיבה – לבדיקה

  const p = link.data.properties;                                              // "אסימון" חד-פעמי – לא הקישור של Supabase עצמו
  const go = `${back}?t=${encodeURIComponent(p.hashed_token)}&ty=${encodeURIComponent(p.verification_type)}#/`; // האפליקציה מאמתת אותו
  return out({ link: go, name: inv.display_name });
});
