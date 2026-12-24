// הגדרות הבנייה של האפליקציה.
import { defineConfig, type Plugin } from 'vite';         // כלי הבנייה
import react from '@vitejs/plugin-react';                  // תמיכה ב-React
import { createHash } from 'node:crypto';                  // "טביעת אצבע" לגרסה
import { readFileSync, writeFileSync } from 'node:fs';     // קריאה/כתיבה של sw.js אחרי הבנייה
import { resolve } from 'node:path';                       // נתיבים
import { HOME_URLS } from './src/lib/rest-urls.ts';        // כתובות מסך הבית (אותה הגדרה שהאפליקציה משתמשת בה)
import { API_PROXY, OWN_DOMAIN, SUPABASE_DIRECT } from './src/config.ts'; // הכתובת שלנו (לטלפונים כשרים)

// ---------- 1. מסך הבית מתחיל להביא נתונים עוד לפני שהקוד נטען ----------
// סקריפט קטן בתוך index.html: לקהל (לא מחובר, לא חוזר מקישור כניסה) מתחיל מיד את שתי הקריאות של מסך הבית.
// הקוד (rest.ts) לוקח את התשובות האלה במקום לשלוח שוב. כך הנתונים מגיעים במקביל להורדת הקוד ולא אחריו.
function earlyData(): Plugin {
  const origin = new URL(HOME_URLS.corners).origin;      // כתובת המסד
  const js = `(function(){try{` +
    `if(/[?&](code|t)=/.test(location.search))return;` +                                              // חוזרים מקישור כניסה – לא
    `for(var i=0;i<localStorage.length;i++)if(/^sb-.*-auth-token$/.test(localStorage.key(i)||''))return;` + // צוות מחובר – הקוד יקרא בעצמו
    `var D=${JSON.stringify(OWN_DOMAIN)},n=location.hostname,O=(n===D||n.slice(-D.length-1)==='.'+D)?${JSON.stringify(API_PROXY)}:'';` + // נפתחנו מהכתובת שלנו? אז המסד דרכה (כמו onOwnDomain ב-config.ts)
    `var p=window.__nmPre={},g=function(u){if(O)u=u.replace(${JSON.stringify(SUPABASE_DIRECT)},O);p[u]=fetch(u);p[u].catch(function(){})};` + // מתחילים בקשה ושומרים אותה (בכתובת שהקוד יחפש)
    `g(${JSON.stringify(HOME_URLS.corners)});` +                                                       // הפינות (גם בתפריט בכל מסך)
    `var h=location.hash;if(!h||h==='#'||h==='#/')g(${JSON.stringify(HOME_URLS.fresh)});` +            // "חדש" – רק כשנפתחים בבית
    `}catch(e){}})();`;
  return {
    name: 'nm-early-data',
    transformIndexHtml(html, ctx) {
      if (!ctx.path.endsWith('/index.html') || /crm|studio/.test(ctx.path)) return html; // רק האפליקציה, לא ניהול הלקוחות ולא הסטודיו
      return html.replace('</title>', `</title>\n    <link rel="preconnect" href="${origin}" crossorigin />` + // חיבור מוקדם למסד
        `\n    <link rel="preconnect" href="https://lh3.googleusercontent.com" crossorigin />` +           // ולתמונות הממוזערות
        `\n    <script>/* נתוני מסך הבית מתחילים לרדת מיד */${js}</script>`);
    },
  };
}

// ---------- 2. sw.js מקבל את רשימת הקבצים של הבנייה ו-VERSION חדש – אוטומטית ----------
const PUBLIC_PRECACHE = ['logo.png', 'brand-logo.png', 'icon-192.png', 'manifest.webmanifest', 'fonts/SecularOne.woff2', 'fonts/Heebo.woff2']; // קבצים קבועים שצריך כדי להיפתח בלי רשת
const AUDIENCE_PAGES = /src\/(pages\/(New|CornerPage|ItemPage|Advertise|RequestForm|LegacyCorner|Liked)|components\/(PrayerPopup|RafflePopup))\.tsx$/; // מסכי הקהל (קטנים) + שני החלונות הקופצים שנטענים בכל פתיחה – נשמרים מראש לעבודה בלי רשת

function swManifest(): Plugin {
  let outDir = 'dist';                                     // לאן נבנה
  let files: string[] = [];                                // מה לשמור מראש
  let entry = '';                                          // הקובץ הראשי
  let version = '';                                        // טביעת האצבע של הבנייה
  return {
    name: 'nm-sw-manifest',
    apply: 'build',                                        // רק בבנייה
    configResolved(c) { outDir = c.build.outDir; },        // לאן נכתבים הקבצים
    generateBundle(_o, bundle) {                           // כל הקבצים של הבנייה ידועים כאן
      const chunks = Object.values(bundle).flatMap((b) => (b.type === 'chunk' ? [b] : [])); // רק קבצי קוד
      const byName = new Map(chunks.map((c) => [c.fileName, c])); // חיפוש לפי שם
      const want = new Set<string>();                      // מה נכנס לרשימה
      const add = (file: string) => {                      // מוסיף קובץ קוד + מה שהוא מייבא + העיצוב שלו
        if (want.has(file)) return;
        const c = byName.get(file); if (!c) return;
        if (c.facadeModuleId?.includes('supabase-client') || c.name === 'supabase-client') return; // ספריית Supabase – רק לצוות, לא מראש
        want.add(file);
        c.viteMetadata?.importedCss.forEach((css) => want.add(css)); // העיצוב
        c.imports.forEach(add);                            // קבצים שהוא מייבא
      };
      const main = chunks.find((c) => c.isEntry && c.name === 'main'); // הקובץ הראשי של האפליקציה
      if (!main) throw new Error('sw: לא נמצא הקובץ הראשי');
      entry = main.fileName; add(entry);                   // הראשי וכל מה שנטען איתו
      chunks.filter((c) => c.facadeModuleId && AUDIENCE_PAGES.test(c.facadeModuleId.replace(/\\/g, '/'))).forEach((c) => add(c.fileName)); // מסכי הקהל
      files = [...want, ...PUBLIC_PRECACHE];               // + לוגו ואייקונים
      const h = createHash('sha256');                      // טביעת אצבע: כל שמות הקבצים (השם משתנה כשהתוכן משתנה) + index.html + הקבצים הקבועים + sw.js
      Object.values(bundle).map((b) => b.fileName).sort().forEach((f) => h.update(f));
      Object.values(bundle).forEach((b) => { if (b.type === 'asset' && b.fileName.endsWith('.html')) h.update(b.source); });
      [...PUBLIC_PRECACHE, 'sw.js'].forEach((f) => h.update(readFileSync(resolve('public', f)))); // כולל sw.js עצמו: שינוי בו = מגירה חדשה (לא דורסים את המגירה הפעילה)
      version = h.digest('hex').slice(0, 12);              // 12 תווים מספיקים
    },
    closeBundle() {                                        // אחרי שהכול (כולל public/sw.js) הועתק ל-dist
      const p = resolve(outDir, 'sw.js');
      const src = readFileSync(p, 'utf8');
      const out = src
        .replace(/const VERSION = 'dev';/, `const VERSION = '${version}';`)                    // הגרסה
        .replace(/const ENTRY = '';/, `const ENTRY = ${JSON.stringify(entry)};`)               // הקובץ הראשי
        .replace(/const PRECACHE = \[\];/, `const PRECACHE = ${JSON.stringify(files)};`)      // הרשימה
        .replace(/const BUILT = 0;/, `const BUILT = ${Date.now()};`);                         // מתי נבנה (כדי שטלפון לא יחזור לגרסה ישנה יותר)
      if (out === src || out.includes("VERSION = 'dev'") || out.includes('const BUILT = 0;')) throw new Error('sw: ההחלפה ב-sw.js נכשלה'); // הגנה: לא לשחרר SW בלי גרסה
      writeFileSync(p, out);
    },
  };
}

export default defineConfig({
  base: '/nechami-app/',                                   // אותה כתובת כמו האפליקציה הקיימת – מי שהתקין לא מתקין מחדש
  plugins: [react(), earlyData(), swManifest()],           // React + נתונים מוקדמים + רשימת קבצים ל-SW
  build: {
    target: 'es2020',                                      // תומך גם בטלפונים ישנים יחסית
    sourcemap: false,                                      // בלי קבצי דיבאג בגרסה האמיתית (קטן יותר)
    rollupOptions: {
      input: {
        main: 'index.html',                                // האפליקציה
        crm: 'crm/index.html',                             // ניהול הלקוחות (האפליקציה של יודי, מחוברת למסד)
        studio: 'studio/index.html',                       // סטודיו העריכה (של יודי, נפתח בכניסת הצוות – scripts/import_studio.py)
      },
    },
  },
});
