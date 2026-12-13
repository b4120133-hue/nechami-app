// push: התראות לטלפון כשעולה תוכן חדש (Web Push, בלי שירות חיצוני ובלי עלות).
// key         – הקהל: "המפתח הציבורי" שהטלפון צריך כדי להירשם (נוצר פעם אחת ונשמר במסד).
// subscribe   – הקהל: רישום הטלפון. unsubscribe – ביטול.
// notify      – רק צוות מחובר: אחרי פרסום פריט לקהילה. נשלחת התראה אחת לכל הרשומים.
// due         – השעון של המסד: מפרסם את מה שתוזמן והגיע זמנו (לא בשבת ובחג).
// הגנות: פריט נשלח פעם אחת בלבד (push_claim במסד), לא יותר מהתראה אחת ל-15 דקות, לא בשבת ובחג (זמנים מ-Hebcal), וטלפון שהסיר את האפליקציה נמחק מהרשימה.
import { createClient } from 'npm:@supabase/supabase-js@2';                  // הספרייה של Supabase
import * as webpush from 'jsr:@negrel/webpush@0.5.0';                        // שליחת Web Push (הצפנה + VAPID) – בלי Node

const APP = 'https://b4120133-hue.github.io/nechami-app/';                    // כתובת האפליקציה (גם "איש הקשר" של השולח – לא מייל)
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.notify\.windows\.com$/, /^android\.googleapis\.com$/]; // רק שרתי התראות אמיתיים
const cors = {                                                                // מותר לקרוא מהאפליקציה בדפדפן
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) =>                                  // תשובה בפורמט קבוע
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const db = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); // מפתח השרת (לא יוצא החוצה)

async function vapid(admin: ReturnType<typeof db>) {                          // המפתח של השולח: קיים → טוענים; אין → יוצרים פעם אחת
  let { data, error } = await admin.from('push_keys').select('jwk').eq('id', 1).maybeSingle();
  if (error) throw new Error('push_keys: ' + error.message);                 // המסד לא עונה – לא יוצרים מפתח חדש בטעות
  if (!data) {
    const keys = await webpush.generateVapidKeys({ extractable: true });      // זוג מפתחות חדש
    const w = await admin.from('push_keys').upsert({ id: 1, jwk: await webpush.exportVapidKeys(keys) }, { onConflict: 'id', ignoreDuplicates: true }); // שתי קריאות במקביל → נשמר רק הראשון
    if (w.error) throw new Error('push_keys save: ' + w.error.message);
    ({ data } = await admin.from('push_keys').select('jwk').eq('id', 1).single()); // תמיד משתמשים במה שבמסד
  }
  return webpush.importVapidKeys(data!.jwk as webpush.ExportedVapidKeys, { extractable: true });
}

function shabbatNow(d = new Date()): boolean {                                // גיבוי בלבד (המקור לא ענה): שישי 14:00 – מוצ"ש 22:00, שעון ישראל
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  const h = Number(p.hour);
  return (p.weekday === 'Fri' && h >= 14) || (p.weekday === 'Sat' && h < 22);
}

let holy: { at: number; ev: { t: number; inn: boolean }[] } | null = null;     // זמני כניסה/יציאה של שבתות וחגים (נשמר שעה)
async function holyNow(now = new Date()): Promise<boolean> {                  // עכשיו שבת או יום טוב? (לפי Hebcal, ירושלים – הכי מוקדם בכניסה)
  try {
    if (!holy || now.getTime() - holy.at > 3_600_000) {
      const day = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString().slice(0, 10);
      const r = await fetch(`https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&c=on&M=on&i=on&b=40&geo=pos&latitude=31.778&longitude=35.235&tzid=Asia/Jerusalem&start=${day(-3)}&end=${day(2)}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('hebcal ' + r.status);
      const j = await r.json() as { items: { date: string; category: string }[] };
      holy = { at: now.getTime(), ev: j.items.filter((i) => (i.category === 'candles' || i.category === 'havdalah') && i.date.includes('T'))
        .map((i) => ({ t: Date.parse(i.date), inn: i.category === 'candles' })).sort((a, b) => a.t - b.t) };
    }
    const t = now.getTime();
    const last = [...holy.ev].reverse().find((e) => e.t <= t + 20 * 60_000); // 20 דק' לפני הדלקת נרות – כבר שקט
    if (!last) return false;
    return last.inn || t < last.t + 35 * 60_000;                              // אחרי צאת שבת/חג – עוד 35 דק' (רבנו תם)
  } catch (e) { console.error('holy', e); return shabbatNow(now); }            // המקור לא ענה → לפחות שבת לפי השעון
}

const b64url = (s: unknown, min: number, max: number) => typeof s === 'string' && s.length >= min && s.length <= max && /^[A-Za-z0-9_-]+=*$/.test(s); // בדיקת מפתח מהטלפון

async function sendNew(admin: ReturnType<typeof db>, item: string): Promise<Record<string, unknown>> { // שולח לכל הרשומים "חדש: …" על פריט אחד
  const { data: title, error } = await admin.rpc('push_claim', { p_item: item }); // "תופסים" – פעם אחת בלבד
  if (error) throw new Error('push_claim: ' + error.message);
  if (typeof title !== 'string' || title.startsWith('!')) return { skipped: String(title ?? '').slice(1) || 'none' };

  const server = await webpush.ApplicationServer.new({ contactInformation: APP, vapidKeys: await vapid(admin) });
  const msg = JSON.stringify({ title: 'הקהילה של נחמי', body: `חדש: ${title}`, url: `#/i/${item}`, tag: 'new-item' }); // מה שמופיע בטלפון
  let sent = 0, gone = 0, last = '';
  for (;;) {                                                                // כל הרשומים, 500 בכל פעם (לפי הסדר – מחיקה באמצע לא גורמת לדלג על אף אחד)
    const { data: subs } = await admin.from('push_subs').select('endpoint,p256dh,auth,fails').gt('endpoint', last).order('endpoint').limit(500);
    if (!subs?.length) break;
    for (let i = 0; i < subs.length; i += 50) {                             // 50 במקביל
      await Promise.all(subs.slice(i, i + 50).map(async (s) => {
        try {
          await server.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }).pushTextMessage(msg, { ttl: 60 * 60 * 24, urgency: webpush.Urgency.Normal }); // נשמרת יום אם הטלפון כבוי
          sent++; await admin.from('push_subs').update({ last_ok: new Date().toISOString(), fails: 0 }).eq('endpoint', s.endpoint);
        } catch (e) {
          const st = e instanceof webpush.PushMessageError ? e.response.status : 0;
          if (st === 404 || st === 410 || s.fails >= 4) { gone++; await admin.from('push_subs').delete().eq('endpoint', s.endpoint); } // הסירה את האפליקציה / נכשל 5 פעמים
          else await admin.from('push_subs').update({ fails: s.fails + 1 }).eq('endpoint', s.endpoint);
        }
      }));
    }
    if (subs.length < 500) break;
    last = subs[subs.length - 1].endpoint;                                  // ממשיכים מאחרי האחרון
  }
  await admin.from('push_log').insert({ item_id: item, sent, gone });         // יומן
  return { sent, gone };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });  // בדיקה מקדימה של הדפדפן
  if (req.method !== 'POST') return out({ error: 'POST בלבד' }, 405);
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 4000) return out({ error: 'בקשה גדולה מדי' }, 413);              // 🛡️ אין סיבה לבקשה גדולה
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const admin = db();

  if (body.action === 'key') {                                                // ----- המפתח הציבורי (לרישום) -----
    try {
      const keys = await vapid(admin);
      return out({ key: await webpush.exportApplicationServerKey(keys) });    // 65 בתים, כבר בפורמט שהדפדפן צריך (base64url)
    } catch (e) { console.error('vapid', e); return out({ error: 'תקלה במפתח', detail: String((e as Error)?.message ?? e).slice(0, 200) }, 500); } // הסיבה – ליומן ולבדיקה
  }

  if (body.action === 'subscribe' || body.action === 'unsubscribe') {         // ----- רישום / ביטול של טלפון -----
    const sub = (body.sub ?? {}) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    let u: URL;
    try { u = new URL(String(sub.endpoint ?? '')); } catch { return out({ error: 'כתובת לא תקינה' }, 400); }
    if (u.protocol !== 'https:' || !PUSH_HOSTS.some((r) => r.test(u.hostname))) return out({ error: 'שרת התראות לא מוכר' }, 400); // 🛡️ לא שולחים לכתובות אקראיות
    if (body.action === 'unsubscribe') {
      await admin.from('push_subs').delete().eq('endpoint', u.href);
      return out({ ok: true });
    }
    if (!b64url(sub.keys?.p256dh, 60, 120) || !b64url(sub.keys?.auth, 16, 40)) return out({ error: 'מפתחות לא תקינים' }, 400);
    const { data: had } = await admin.from('push_subs').select('endpoint').eq('endpoint', u.href).maybeSingle(); // כבר רשום?
    const { error } = await admin.from('push_subs').upsert({ endpoint: u.href, p256dh: sub.keys!.p256dh, auth: sub.keys!.auth, fails: 0 }, { onConflict: 'endpoint' });
    if (error) return out({ error: 'לא נשמר. נסו שוב' }, 500);
    if (had) return out({ ok: true });                                        // רישום חוזר – בלי הודעת "ברוכה הבאה" נוספת
    try {                                                                     // התראת אישור – גם מוכיחה שהרישום באמת עובד
      const server = await webpush.ApplicationServer.new({ contactInformation: APP, vapidKeys: await vapid(admin) });
      await server.subscribe({ endpoint: u.href, keys: { p256dh: sub.keys!.p256dh!, auth: sub.keys!.auth! } })
        .pushTextMessage(JSON.stringify({ title: 'הקהילה של נחמי', body: 'מעולה! מעכשיו תקבלי התראה כשעולה משהו חדש 🔔', url: '#/', tag: 'welcome' }), { ttl: 60 * 60, urgency: webpush.Urgency.Normal });
      await admin.from('push_subs').update({ last_ok: new Date().toISOString() }).eq('endpoint', u.href);
      return out({ ok: true });
    } catch (e) {                                                             // לא הגיע → הרישום לא תקין: לא שומרים
      console.error('welcome', e instanceof webpush.PushMessageError ? e.response.status : e);
      await admin.from('push_subs').delete().eq('endpoint', u.href);
      return out({ error: 'הטלפון לא קיבל את ההתראה. נסו שוב' }, 502);
    }
  }

  if (body.action === 'notify') {                                             // ----- התראה על פריט שפורסם -----
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''); // מי מבקש
    const { data: who } = await admin.auth.getUser(jwt);
    if (!who.user) return out({ error: 'צריך להתחבר' }, 401);
    const { data: me } = await admin.from('staff').select('role').eq('user_id', who.user.id).maybeSingle();
    if (!me) return out({ error: 'רק צוות' }, 403);
    const item = String(body.item ?? '');
    if (!/^[0-9a-f-]{36}$/.test(item)) return out({ error: 'פריט לא תקין' }, 400);
    if (await holyNow()) {                                                    // שבת או חג – לא שולחים (וגם לא נשלח אחר כך: הפריט כבר מופיע ב"חדש")
      const { data: t } = await admin.rpc('push_claim', { p_item: item });
      if (typeof t === 'string' && !t.startsWith('!')) await admin.from('push_log').insert({ item_id: item, note: 'שבת / חג – לא נשלח' });
      return out({ skipped: 'shabbat-or-chag' });
    }
    try { return out(await sendNew(admin, item)); } catch (e) { console.error(e); return out({ error: 'תקלה במסד' }, 500); }
  }

  if (body.action === 'due') {                                                // ----- פרסום מתוזמן (השעון של המסד קורא כל 5 דקות) -----
    if (await holyNow()) return out({ skipped: 'shabbat-or-chag' });          // בשבת ובחג לא מפרסמים; אחרי צאת השבת – ממשיכים
    const { data: rows, error } = await admin.rpc('publish_due');             // מפרסם רק מה שמנהלת תזמנה והגיע זמנו (קריאה מבחוץ לא יכולה להקדים כלום)
    if (error) { console.error('due', error); return out({ error: 'תקלה במסד' }, 500); }
    for (const r of (rows ?? []) as { id: string; quiet: boolean }[]) if (!r.quiet) await sendNew(admin, r.id).catch((e) => console.error('due push', e)); // התראה – רק לפריט רגיל, לא לברכות
    return out({ published: rows?.length ?? 0 });
  }

  return out({ error: 'פעולה לא מוכרת' }, 400);
});
