// staff-google: "כניסה עם גוגל" לצוות. הטלפון שולח אישור זמני מחלון Google, והשרת בודק מול Google של מי הוא.
// נכנס רק מי שהמייל שלו ברשימת הצוות (staff_invites). כל השאר נדחים, ולא נפתח להם חשבון.
import { createClient } from 'npm:@supabase/supabase-js@2';                  // הספרייה של Supabase

const CLIENT_ID = '927937584842-r10vtf6s84u2lmfrt78j24dc3elvqn4l.apps.googleusercontent.com'; // החיבור הקיים של יודי ל-Google (ציבורי)
const cors = {                                                                // מותר לקרוא מהאפליקציה בדפדפן
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                  // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });  // בדיקה מקדימה של הדפדפן
  if (req.method !== 'POST') return out({ error: 'method' }, 405);

  const body = await req.json().catch(() => null);                             // { token }
  const token = typeof body?.token === 'string' ? body.token : '';             // האישור הזמני מ-Google
  if (!token || token.length > 4096) return out({ error: 'google' }, 401);     // חסר / לא הגיוני

  const g = await fetch('https://oauth2.googleapis.com/tokeninfo', {           // שואלים את Google של מי האישור (בגוף הבקשה, לא בכתובת)
    method: 'POST', body: new URLSearchParams({ access_token: token }), signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!g || g.status >= 500) return out({ error: 'unavailable' }, 503);        // Google לא עונה
  const info = await g.json().catch(() => null);
  if (!g.ok || info?.aud !== CLIENT_ID) return out({ error: 'google' }, 401);  // לא תקף, או שניתן לאפליקציה אחרת
  if (String(info.email_verified) !== 'true' || !info.email) return out({ error: 'google' }, 401); // מייל לא מאומת

  const email = String(info.email).trim().toLowerCase();                       // המייל ש-Google אישר (לא מה שהטלפון טוען)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); // מפתח השרת
  const { data: inv, error } = await admin.from('staff_invites').select('email').eq('email', email).maybeSingle(); // ברשימת הצוות?
  if (error) return out({ error: 'unavailable' }, 503);                        // המסד לא ענה – לא "לא בצוות"
  if (!inv) return out({ error: 'not_staff' }, 403);                           // לא ברשימה

  let link = await admin.auth.admin.generateLink({ type: 'magiclink', email }); // יש חשבון → אסימון כניסה חד-פעמי
  if (link.error) link = await admin.auth.admin.generateLink({ type: 'invite', email }); // כניסה ראשונה → נפתח חשבון
  if (link.error || !link.data.properties) return out({ error: 'unavailable' }, 503);
  return out({ t: link.data.properties.hashed_token, ty: link.data.properties.verification_type }); // האפליקציה מאמתת ונכנסת
});
