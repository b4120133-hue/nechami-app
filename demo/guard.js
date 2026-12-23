// "השומר" של סביבת הניסיון. רץ לפני כל קוד אחר בדף (גם בסטודיו ובלקוחות).
// קוראים מהמסד האמיתי רק מה שכל אחד בקהל רואה. כל שמירה, מחיקה, כניסה או שליחה נענית כאן בדפדפן, ולא יוצאת לאינטרנט.
(function () {
  var DB = '__SUPABASE_URL__';                                             // כתובת המסד (מוחלפת בבנייה)
  var UID = '00000000-0000-4000-8000-000000000ad0';                        // אשת צוות מדומה (רק בדפדפן)
  var KEY = 'sb-' + new URL(DB).hostname.split('.')[0] + '-auth-token';    // איפה האפליקציה מחפשת חיבור
  var MODE = 'demo:staff';                                                 // האם מציגים את מסכי הצוות
  var staff = false;
  try { staff = localStorage.getItem(MODE) === '1'; } catch (e) { /* אין אחסון – קהל */ }

  function b64(o) { return btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); } // קידוד לכרטיס הכניסה המדומה
  try {
    if (staff) localStorage.setItem(KEY, JSON.stringify({                  // כניסה מדומה (המסד האמיתי לא מכיר אותה)
      access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp: 4102444800, role: 'authenticated' }) + '.x', refresh_token: 'x', token_type: 'bearer',
      expires_in: 3600, expires_at: 4102444800, user: { id: UID, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }));
    else localStorage.removeItem(KEY);                                     // קהל – בלי כניסה
  } catch (e) { /* אין אחסון */ }

  // ---------- נתונים מומצאים למסכי הצוות (בלי שום פרט אמיתי) ----------
  var ago = function (h) { return new Date(Date.now() - h * 36e5).toISOString(); }; // לפני כך וכך שעות
  var day = function (n) { return new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); }; // לפני כך וכך ימים
  var it = function (n, o) {                                               // פריט מומצא
    return Object.assign({ id: 'dddddddd-0000-4000-8000-' + String(n).padStart(12, '0'), corner_id: null, title: '', kind: 'text', body: 'טקסט לדוגמה', url: null, drive_file_id: null, storage_path: null, mime: null,
      thumb_path: null, status: 'draft', source: 'upload', created_by: UID, published_at: null, created_at: ago(n), updated_at: ago(n), expires_at: null, published_to: [], advertiser_id: null, size_bytes: null, duration_s: null,
      allow_download: false, publish_at: null, publish_quiet: false, coupon_code: null, coupon_store: null, coupon_deal: null, pinned: false, off_new: false }, o);
  };
  var ITEMS = [
    it(1, { title: 'דוגמה: טיפ לניקוי תנור', status: 'pending_review' }),
    it(2, { title: 'דוגמה: מתכון לעוגת גבינה', status: 'pending_review' }),
    it(3, { title: 'דוגמה: סרטון בלי פינה', source: 'sort' }),
    it(4, { title: 'דוגמה: חידה לשבת', status: 'changes_requested' }),
  ];
  var req = function (n, kind, name, details) { return { id: 'eeeeeeee-0000-4000-8000-' + String(n).padStart(12, '0'), kind: kind, name: name, phone: '0500000000', data: details, for_shabbat: null, photo_path: null, status: 'new', created_at: ago(n * 5), handled_by: null }; };
  var TABLES = {
    staff: [{ user_id: UID, role: 'admin', display_name: 'נחמי', can_crm: true }],
    requests: [req(1, 'lost', 'דוגמה א׳', { text: 'נאבד תיק כחול באזור התחנה' }), req(2, 'found', 'דוגמה ב׳', { text: 'נמצאו משקפיים ליד הגן' })],
    reviews: [{ item_id: ITEMS[3].id, note: 'לקצר קצת את הטקסט', created_at: ago(3) }],
    daily_stats: Array.from({ length: 30 }, function (_, i) { return { day: day(i), item_id: null, opens: 60 + (i * 37) % 90 }; }),
    crm_docs: [], studio_tasks: [], staff_invites: [],
    backup_runs: [{ at: ago(4) }],
  };
  TABLES.crm_docs = [{ id: 'c1', col: 'customers', doc: { id: 'c1', name: 'לקוח לדוגמה', phone: '050-0000000' } }]; // לקוח מומצא אחד, בלי חוב
  var RPC = {
    visit_stats: { people: { today: 84, week: 412, weekPrev: 365, month: 1210, all: 1840 }, avg: { today: 135, week: 128, month: 119 }, totalToday: 11340, freq: { once: 320, few: 540, many: 350 }, top: [{ visits: 41, seconds: 5200 }, { visits: 33, seconds: 4100 }] },
    team: [{ email: 'nechami@example.com', display_name: 'נחמי', role: 'admin', can_crm: true, joined: true, last_seen: ago(1) }, { email: 'editor@example.com', display_name: 'צוות לדוגמה', role: 'editor', can_crm: false, joined: true, last_seen: ago(20) }],
    request_to_client: { num: 1, name: 'לקוח לדוגמה', existed: false },
    raffle_admin: { live: false, draws: [], settings: { open: false, title: 'הגרלה בקהילה של נחמי', prize: 'פרס לדוגמה', rules: 'תקנון לדוגמה', ends_at: null, per_signup: 1, per_friend: 5 },
      entries: [{ id: 'r1', name: 'משתתף לדוגמה', phone: '0500000000', code: 'abc1234', created_at: ago(30), friends: 3, tickets: 16 }] },
    raffle_join: { code: 'abc1234' }, raffle_mine: { friends: 3, tickets: 16 },
  };

  var realFetch = window.fetch.bind(window);                               // השליחה המקורית
  var reply = function (body, status, total) {                             // תשובה מקומית, כאילו מהשרת
    var h = { 'content-type': 'application/json' }; if (total != null) h['content-range'] = '*/' + total;
    return Promise.resolve(new Response(body === undefined || status === 204 ? null : JSON.stringify(body), { status: status || 200, headers: h }));
  };
  function pass(value, rule) {                                             // סינון פשוט כמו במסד: eq / in / is.null / not.is.null
    if (rule === 'is.null') return value === null;
    if (rule === 'not.is.null') return value !== null;
    if (rule.indexOf('eq.') === 0) return String(value) === rule.slice(3);
    if (rule.indexOf('gte.') === 0) return String(value) >= rule.slice(4);
    if (rule.indexOf('neq.') === 0) return String(value) !== rule.slice(4);
    if (rule.indexOf('in.(') === 0) return rule.slice(4, -1).replace(/"/g, '').split(',').indexOf(String(value)) >= 0;
    return false;                                                          // כלל אחר – לא מציגים פריט מומצא
  }
  function pick(rows, q) {                                                 // השורות שמתאימות לבקשה
    return rows.filter(function (r) {
      var ok = true;
      q.forEach(function (rule, k) { if (k in r || k === 'or') ok = ok && k !== 'or' && pass(r[k], rule); });
      return ok;
    });
  }
  function one(headers, rows) { return /vnd\.pgrst\.object/.test(headers.get('accept') || '') ? rows[0] || null : rows; } // שורה אחת או רשימה

  window.fetch = function (input, init) {
    var r; try { r = new Request(input, init); } catch (e) { return realFetch(input, init); }
    var u = new URL(r.url), m = r.method, read = m === 'GET' || m === 'HEAD';
    if (u.origin === location.origin || !/^https?:$/.test(u.protocol)) return realFetch(input, init); // הקבצים של האפליקציה עצמה
    if (u.origin !== DB) return read ? realFetch(input, init) : reply({}, 200); // אתר אחר: רק קריאה
    var path = u.pathname, rest = path.indexOf('/rest/v1/') === 0 ? path.slice(9) : '';
    var open = read || path.indexOf('/storage/v1/object/sign/') === 0 || rest === 'rpc/raffle_info'; // קריאות שמותר להעביר
    if (path === '/functions/v1/weather') return reply({ issued: 'דוגמה', cities: Object.fromEntries(['510', '402', '114', '115', '507', '202', '513', '520', '204', '207', '209', '203'].map(function (c, i) { return [c, [0, 1, 2].map(function (d) { return { date: day(-d), min: 8 + i % 5, max: 15 + i % 6, code: [1220, 1250, 1230][i % 3] }; })]; })) }); // תחזית מומצאת
    if (/^\/(auth|functions)\/v1\//.test(path)) return reply({ message: 'סביבת ניסיון' }, 503); // כניסה ופונקציות – לא מגיעות לשרת
    if (!open) {                                                           // שמירה / מחיקה / שליחה → תשובה מקומית
      if (rest.indexOf('rpc/') === 0) {
        var fn = rest.slice(4);
        if (fn === 'schedule_items') return r.json().then(function (b) { return reply((b.p_list || []).length); });
        return reply(fn in RPC ? RPC[fn] : null);
      }
      if (/representation/.test(r.headers.get('prefer') || '')) return r.json().catch(function () { return {}; }).then(function (b) { return reply(one(r.headers, [].concat(b))); });
      return reply(rest ? undefined : { Key: 'demo', path: 'demo', Id: 'demo' }, rest ? 204 : 200);
    }
    var clean = function () {                                              // קריאה כקהל: בלי הכניסה המדומה
      var h = new Headers(r.headers); h.delete('authorization');
      return r.text().then(function (b) { return realFetch(r.url, { method: m, headers: h, body: read ? undefined : b, signal: r.signal }); });
    };
    if (staff && rest in TABLES) {                                         // טבלאות של הצוות – רק מומצאות, לא פונים למסד
      var rows = pick(TABLES[rest], u.searchParams);
      return m === 'HEAD' ? reply(undefined, 200, rows.length) : reply(one(r.headers, rows), 200, rows.length);
    }
    if (staff && rest === 'items') {                                       // פריטים: האמיתיים שפורסמו + המומצאים
      var mine = Number(u.searchParams.get('offset') || 0) ? [] : pick(ITEMS, u.searchParams);
      if (u.searchParams.has('title')) mine = [];                          // חיפוש – רק האמיתיים
      return clean().then(function (res) {
        if (!mine.length || !res.ok) return res;
        if (m === 'HEAD') return reply(undefined, 200, Number((res.headers.get('content-range') || '/0').split('/')[1] || 0) + mine.length);
        return res.json().then(function (d) { return Array.isArray(d) ? reply(mine.concat(d), 200) : reply(d || mine[0] || null); });
      });
    }
    return clean();
  };

  var xo = XMLHttpRequest.prototype.open;                                  // הדרך השנייה לשלוח (העלאת קבצים)
  XMLHttpRequest.prototype.open = function (method, url) {
    var out = new URL(url, location.href);
    if (out.origin !== location.origin && /^https?:$/.test(out.protocol) && !/^(GET|HEAD)$/i.test(method)) throw new Error('סביבת ניסיון: לא מעלים קבצים'); // לא יוצא כלום
    return xo.apply(this, arguments);
  };
  navigator.sendBeacon = function () { return true; };                     // ספירות ברקע – לא נשלחות
  var WS = window.WebSocket;                                               // חיבור חי למסד – סגור
  window.WebSocket = function (url, p) { if (String(url).indexOf(new URL(DB).hostname) >= 0) throw new Error('סביבת ניסיון'); return p ? new WS(url, p) : new WS(url); };
  if (navigator.serviceWorker) navigator.serviceWorker.register = function () { return new Promise(function () {}); }; // בלי שמירה בדפדפן – תמיד רואים את הבנייה האחרונה

  addEventListener('DOMContentLoaded', function () {                       // פס קטן למעלה: סביבת ניסיון + מעבר קהל / צוות
    if (window.top !== window) return;                                     // לא בתוך חלון פנימי
    var b = document.createElement('div');
    b.id = 'demo-bar'; b.dir = 'rtl';
    b.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:4px 14px;background:#1d0a35;color:#f0d58f;font:15px Heebo,sans-serif';
    b.innerHTML = '<span>סביבת ניסיון – שום דבר לא נשמר</span>';
    var s = document.createElement('button');
    s.textContent = staff ? 'לראות כקהל' : 'לראות כצוות';
    s.style.cssText = 'min-height:44px;padding:0 6px;border:0;background:none;color:#fff;font:inherit;text-decoration:underline;cursor:pointer';
    s.onclick = function () { localStorage.setItem(MODE, staff ? '0' : '1'); location.hash = staff ? '#/' : '#/admin/today'; location.reload(); };
    b.appendChild(s); document.body.prepend(b);
  });
})();
