# מכניס את סטודיו העריכה של יודי (nechami-studio) לתוך המערכת, כמו שהוא (שלב א).
# הקוד של יודי לא משתנה – רק החלפות קטנות: כניסה עם כניסת הצוות של האפליקציה במקום חשבון גוגל, כפתור חזרה לאפליקציה,
# בלי קובץ התקנה ובלי sw משלו, קבצי pool/ מהאחסון של האפליקציה, וכפתורי כניסות/ספרייה/אישור שמובילים למסכים של האפליקציה.
# יודי מעדכן את הסטודיו כמה פעמים ביום → להריץ שוב אחרי כל עדכון:  git -C ../repos/nechami-studio pull  ואז  python scripts/import_studio.py
# כל החלפה חייבת להימצא בדיוק פעם אחת. אם יודי שינה את השורה – הסקריפט עוצר עם הודעה, ולא נכתב קובץ חצי-מוחלף.
import pathlib, re, sys                                                  # קבצים, חיפוש תבניות, הודעות

sys.stdout.reconfigure(encoding="utf-8")                                 # עברית בחלון של Windows
V2 = pathlib.Path(__file__).resolve().parent.parent                      # תיקיית האפליקציה
SRC = next((p / "repos" / "nechami-studio" / "index.html" for p in (V2.parent, V2.parent.parent)   # הסטודיו של יודי (העותק המקומי של המאגר שלו)
            if (p / "repos" / "nechami-studio" / "index.html").exists()), None)                   # ליד v2, או שתי רמות למעלה (כשעובדים מ-wt/<שם>)
if SRC is None:                                                          # אין עותק מקומי של המאגר של יודי
    sys.exit("לא נמצא repos/nechami-studio/index.html – קודם git clone של המאגר של יודי")
OUT = V2 / "studio" / "index.html"                                       # לאן נכנס
YUDI = "https://b4120133-hue.github.io/nechami-studio/"                  # האתר של יודי: תמונת נחמית (נבדק: עונה עם CORS פתוח)
POOL = "https://iaexoqubblgancpjhbgz.supabase.co/storage/v1/object/public/pool/"  # pool/ (סדרות נחמית, תשובות) – בדלי הציבורי של האפליקציה, לא ב-GitHub

html = SRC.read_text(encoding="utf-8")                                   # קוראים את הקובץ שלו

def swap(old, new, what):                                                # החלפה אחת, עם בדיקה שבאמת נמצא
    global html
    n = html.count(old)                                                  # כמה פעמים מופיע
    if n != 1:                                                           # לא נמצא / נמצא כמה פעמים → עוצרים (יודי שינה משהו)
        sys.exit(f"לא נמצא בדיוק פעם אחת ({n}): {what}")
    html = html.replace(old, new)                                        # מחליפים
    print("✓", what)                                                     # מדווחים

# ---------- 1. כניסה: הגשר נטען ראשון, והדף מוסתר עד שהגשר אומר "צוות" ----------
GATE = """<script>
/* כניסת צוות (נוסף ע"י scripts/import_studio.py): הסטודיו נפתח רק אחרי שהגשר (src/studio/bridge.ts) בדק שזה איש צוות.
   עד אז הדף מוסתר. lockState() ו-isAdmin() של יודי קוראים את window.__studioStaff שהגשר ממלא. */
window.__studioStaff = null;
document.documentElement.classList.add('stWait');
</script>
<style>html.stWait body{visibility:hidden}
/* הספרייה, האישורים והכניסות – רק בתפריט של האפליקציה, לא פעמיים (14.12) */
#hApprove,#hStats,#hLib{display:none!important}</style>
<script type="module" src="/src/studio/bridge.ts"></script>
"""
swap('<meta charset="utf-8">', '<meta charset="utf-8">\n' + GATE, "A4 הגשר בתחילת head")
swap('<link rel="manifest" href="manifest.json?v=3">', '', "A1 בלי קובץ התקנה (ההתקנה היא של האפליקציה הראשית)")
swap('<script>if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(()=>{});}</script>',
     '', "A2 בלי sw נפרד (ה-sw של האפליקציה מטפל)")
swap('<title>הקהילה</title>', '<title>סטודיו · הקהילה של נחמי</title>', "כותרת חלון")

swap('<img src="UklGR', '<img src="data:image/webp;base64,UklGR',   # במנעול של גוגל: תמונה בלי "data:" (תקלה אצל יודי) – כלי הבנייה מחפש קובץ בשם הזה ונופל
     "תמונת המנעול – data: חסר")
swap('id+":￿"', 'id+":\\uffff"', "תו U+FFFF כתוב ככתוב-בריחה (אחרת כלי הבנייה לא מצליח לקרוא את ה-HTML)") # אותו ערך ב-JS, בלי תו "אסור" בקובץ

# ---------- 2. קבצים שהסטודיו מביא בכתובת יחסית ----------
swap('<link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png">',
     '<link rel="icon" href="../icon-192.png"><link rel="apple-touch-icon" href="../icon-192.png">', "אייקון – של האפליקציה")
swap('<img src="nechamit.jpg"', f'<img src="{YUDI}nechamit.jpg"', "תמונת נחמית – מהאתר של יודי")
swap('icon:"icon-192.png",badge:"icon-192.png"', 'icon:"../icon-192.png",badge:"../icon-192.png"', "אייקון בהתראת תזכורת")
n = html.count('"pool/')                                                 # A5: כל הכתובות "pool/..." (סדרות, סרטונים, תשובות)
if n < 10:                                                               # פחות מהצפוי → כנראה יודי שינה את המבנה
    sys.exit(f"נמצאו רק {n} כתובות pool/ – לבדוק ידנית")
html = html.replace('"pool/', f'"{POOL}')                                # מהאחסון של האפליקציה (הצינור של יודי מעלה לשם – pipeline/app_sync.py)
left = re.findall(r"""['`]pool/""", html)                                # pool/ בגרש בודד או בגרש הפוך – לא מטופל
if left:
    sys.exit(f"נשארו כתובות pool/ יחסיות בצורה אחרת: {len(left)}")
print(f"✓ A5 {n} כתובות pool/ → {POOL}")
swap('const i=new Image(); i.onload=()=>{ imgCache[src]=i;',             # תמונה מ-pool שמצוירת על קנבס ונשלחת – צריך CORS, אחרת השמירה נחסמת
     'const i=new Image(); if (/^https:\\/\\/(b4120133-hue\\.github\\.io|iaexoqubblgancpjhbgz\\.supabase\\.co)\\//.test(src)) i.crossOrigin="anonymous"; i.onload=()=>{ imgCache[src]=i;',
     "A5 תמונות pool מצוירות על קנבס (crossOrigin)")

# ---------- 3. A4 המנעול של גוגל → כניסת הצוות של האפליקציה ----------
swap('function lockState(){ try{ const a=JSON.parse(localStorage.getItem("studioAuth")||"null"); return a&&a.exp>Date.now()?a:null; }catch(e){ return null; } }',
     'function lockState(){ return window.__studioStaff||null; } /* import_studio: מי מחובר – מהגשר (כניסת הצוות של האפליקציה) */',
     "A4 lockState מהגשר")
swap('function lockShow(){ if (lockState()) { $("lock").hidden=true; return; } $("lock").hidden=false; }',
     'function lockShow(){ $("lock").hidden=true; } /* import_studio: המנעול של גוגל לא מוצג – הגשר חוסם מי שאינו צוות */',
     "A4 המנעול של גוגל לא מוצג")
swap('$("lockBtn").onclick=()=>{', '$("lockBtn").onclick=()=>{ location.href="../#/login"; return; /* import_studio: כניסת צוות של האפליקציה */',
     "A4 כפתור המנעול → כניסת צוות")
swap('function isAdmin(){ try{ var a=JSON.parse(ls("nmAdmin")||"null"); return !!(a&&a.exp>Date.now()); }catch(e){ return false; } }',
     'function isAdmin(){ var s=window.__studioStaff; return !!(s&&s.role==="admin"); } /* import_studio: נחמי = admin בטבלת staff */',
     "A4 isAdmin מהתפקיד במסד")

# ---------- 4. A6 כפתורי הבית שיש להם מסך באפליקציה ----------
swap('$("hStats").onclick=()=>NMADMIN.open();', '$("hStats").onclick=()=>{ location.href="../#/admin/stats"; };', "A6 כניסות → כמה נכנסו")
swap('$("hLib").onclick=()=>appGo("lib");', '$("hLib").onclick=()=>{ location.href="../#/admin/library"; };', "A6 ספרייה → הספרייה של האפליקציה")
swap('$("hApprove").onclick=()=>appGo("approve");', '$("hApprove").onclick=()=>{ location.href="../#/admin/review"; };', "A6 לאישור → מחכה לאישור")

# ---------- 5. A7 בלי ספירת כניסות לטופס של יודי (לאפליקציה יש ספירה משלה) ----------
swap('window.NMTRACK=function(kind,page){ if (isAdmin()) return;', 'window.NMTRACK=function(kind,page){ return; /* import_studio: בלי ספירה */',
     "A7 NMTRACK לא סופר")

# ---------- 6. A8 כפתור חזרה לאפליקציה – בשורה משלו מעל הכותרת (בכותרת עצמה הוא מסתיר את השם ואת "🏠 בית" בטלפון) ----------
swap('  <header>\n    <img id="hdrLogo"',
     '  <div style="display:flex;justify-content:flex-end;margin:0 0 6px"><a href="../#/" id="toApp" style="color:#f3dc92;font:700 14px Heebo,sans-serif;'
     'text-decoration:none;padding:6px 12px;border:1px solid #c9a24a;border-radius:999px">↩ לאפליקציה</a></div>\n  <header>\n    <img id="hdrLogo"',
     "A8 כפתור חזרה מעל הכותרת")

# ---------- 7. שלב ב: בלי גוגל בכלל (דרייב, גיליונות, טפסים וכניסה עם גוגל → Supabase, ב-src/studio/google-free.ts) ----------
swap('<script src="https://accounts.google.com/gsi/client" async defer></script>', '',
     "B1 בלי ספריית הכניסה של גוגל (הכניסה היא של האפליקציה)")
# google-free.ts מחליף פונקציות של יודי לפי השם. אם יודי שינה שם – עוצרים כאן, ולא מגלים את זה רק אצל נחמי בטלפון.
B_FUNCS = ["gToken", "dApi", "tkSync", "stPosted", "stPostedSet", "rqAnswers", "rqMineL", "rqFilesUI", "rqOpen",   # פונקציות שמוחלפות / נקראות
           "pubBtn", "commPublish", "libSaveBtn", "musicFiles", "libOpen", "libFetch", "apLoad", "apCount", "apTxt",
           "nmSecPublic", "nmItemsLoad", "nmSecAnnounce", "nmItemAnnounce", "nmSecGuess", "nmSecFolder", "nmSecName",
           "dailyOpen", "stCheck", "stAdd", "stAsk", "stList", "stDone", "nmTrash"]
B_VARS = ["TASKS", "tkHash", "RQFILES", "NM_MAIL", "PUB", "pubSave", "LIBSAVED", "NM_MUSIC", "GT", "ymd"]  # משתנים של יודי שהקובץ קורא
B_IDS = ["rqSend", "rqText", "rqLink", "rqOut", "rqMail", "syncOut", "hApproveTxt", "libList", "apOut", "apList", "apFix", "tkWiz"]  # רכיבים במסך
B_OBJS = ["window.NMSTATUS={ask:stAsk,add:stAdd,list:stList,done:stDone", "NMLIB.trash=nmTrash;", "window.NMADMIN={"]  # המודולים המשותפים
for f in B_FUNCS:                                                        # כל פונקציה – עדיין מוגדרת בשם הזה
    if not re.search(r"(?:async\s+)?function\s+" + f + r"\s*\(", html):
        sys.exit(f"B: הפונקציה {f} של יודי לא נמצאה – לעדכן את src/studio/google-free.ts")
for v in B_VARS:                                                         # כל משתנה – עדיין מוגדר
    if not re.search(r"(?:const|let|var)\s+(?:[\w$]+\s*=[^;]*?,\s*)?" + v + r"\s*=", html):
        sys.exit(f"B: המשתנה {v} של יודי לא נמצא – לעדכן את src/studio/google-free.ts")
for i in B_IDS:                                                          # כל רכיב במסך – עדיין קיים
    if f'id="{i}"' not in html:
        sys.exit(f"B: הרכיב #{i} לא נמצא – לעדכן את src/studio/google-free.ts")
for o in B_OBJS:                                                         # המודולים המשותפים – באותו מבנה
    if o not in html:
        sys.exit(f"B: לא נמצא: {o} – לעדכן את src/studio/google-free.ts")
print(f"✓ B {len(B_FUNCS)} פונקציות, {len(B_VARS)} משתנים, {len(B_IDS)} רכיבים ו-{len(B_OBJS)} מודולים שהגשר נשען עליהם – קיימים")

# ---------- 8. תהילים יומי (בקשת נחמי, 14.12) ----------
# פרק ארוך: אם אפשר לחסוך דף בריווח קצת צפוף יותר (או גופן קטן ב-2) – מצופפים. אם לא חוסכים דף – נשאר הריווח הרגיל.
swap('const measure=sz=>{ const lh=sz*1.5, pad=sz*.55;', 'let LH=1.5, PD=.55; const measure=sz=>{ const lh=sz*LH, pad=sz*PD;', "T1 ריווח שאפשר לשנות")
swap('const pages=[]; let cur=[], hh=0; R.forEach((r,i)=>{ if (cur.length&&hh+r.h>BOT-TOP){ pages.push(cur); cur=[]; hh=0; } cur.push(i); hh+=r.h; }); if (cur.length) pages.push(cur);',
     'const split=()=>{ const pages=[]; let cur=[], hh=0; R.forEach((r,i)=>{ if (cur.length&&hh+r.h>BOT-TOP){ pages.push(cur); cur=[]; hh=0; } cur.push(i); hh+=r.h; }); if (cur.length) pages.push(cur); return pages; };\n'
     '  let pages=split(); if (pages.length>1){ const was=pages.length, sz0=sz, R0=R, p0=pages; let ok=false; /* import_studio: פרק ארוך – מצופפים רק עד שנחסך דף */\n'
     '    for (const [s,l,d] of [[sz0,1.4,.5],[sz0,1.32,.45],[sz0-2,1.32,.42],[sz0-4,1.32,.42]]){ sz=s; LH=l; PD=d; R=measure(sz); pages=split(); if (pages.length<was){ ok=true; break; } }\n'
     '    if (!ok){ sz=sz0; LH=1.5; PD=.55; R=R0; pages=p0; } }', "T1 חלוקה לדפים עם ציפוף")
swap('const lh=sz*1.5;\n    idx.forEach(', 'const lh=sz*LH;\n    idx.forEach(', "T1 ציור השורות באותו ריווח")
# "פרק קודם / הבא" רק מציגים פרק אחר (גם כדי להכין מראש). מה שקובע את הסדרה להמשך הוא רק "📌 זה הפרק של היום".
swap('else if (tk.kind==="chapter"){ DT=tk; const shab=', 'else if (tk.kind==="chapter"){ if (R.peekDay!==ymd(today)) R.peek=0; R.pages=null; const tok=R.tok=(R.tok||0)+1; /* import_studio: עד שהדפים מוכנים אין מה לשלוח, ותשובה ישנה לא דורסת חדשה */\n'
     '    const vt=R.peek?Object.assign({},tk,{offset:(tk.offset||0)+R.peek}):tk; DT=vt; const shab=', "T2 הצצה לפרק אחר בלי להזיז את הסדרה")
swap('ch:(((tk.start||1)-1+(tk.offset||0))%150+150)%150+1}; }', 'ch:(((vt.start||1)-1+(vt.offset||0))%150+150)%150+1}; }', "T2 הצצה גם לפני תחילת הסדרה")
swap('R.pages=info0.skip?[]:await tehPages(info0.ch); if (info1){ R.pages=R.pages.concat(await tehPages(info1.ch)); } R.ch=',
     'let pg=info0.skip&&!R.peek?[]:await tehPages(info0.ch); if (info1){ DT=tk; pg=pg.concat(await tehPages(info1.ch)); } if (tok!==R.tok) return; R.pages=pg; R.ch=', "T2 הדפים נשמרים רק אם זה עדיין הפרק שמוצג")
swap('body.className="dtPages"; out.textContent="מכין את הדפים…";',
     'if (R.peek) info.innerHTML=`👀 מוצג <b>פרק ${gem(info0.ch)}</b>${info1?` + פרק ${gem(info1.ch)}`:""} – רק להכנה. מחר הסדרה ממשיכה כרגיל.`; body.className="dtPages"; out.textContent="מכין את הדפים…";', "T2 הסבר בזמן הצצה")
swap('`Tehillim_${R.ch}_${i+1}.jpg`,{type:"image/jpeg"})),out)){ tk.sent=ymd(new Date()); tkSave(); homeBadge(); } }));',
     '`Tehillim_${R.ch}_${i+1}.jpg`,{type:"image/jpeg"})),out)&&!R.peek){ tk.sent=ymd(new Date()); tkSave(); homeBadge(); } }));', "T2 שליחת פרק אחר לא מסמנת שהיומי נשלח")
swap('()=>{ tk.offset--; tkSave(); dailyOpen(); })', '()=>{ R.peek=(R.peek||0)-1; R.peekDay=ymd(new Date()); dailyOpen(); })', "T2 פרק קודם")
swap('()=>{ tk.offset++; tkSave(); dailyOpen(); })', '()=>{ R.peek=(R.peek||0)+1; R.peekDay=ymd(new Date()); dailyOpen(); })', "T2 פרק הבא")
swap('    btns.append(nav);\n', '    if (R.peek){ const fix=document.createElement("div"); fix.className="row"; fix.append(mk("↩ לפרק של היום","btn btn-ghost btn-small",()=>{ R.peek=0; dailyOpen(); }),\n'
     '      mk("📌 זה הפרק של היום","btn btn-gold btn-small",()=>{ tk.offset=(tk.offset||0)+R.peek; R.peek=0; tkSave(); dailyOpen(); })); btns.append(fix); }\n    btns.append(nav);\n', "T2 לקבוע את הפרק של היום")
# היום והתאריך כתובים ליד הפרק, וגם מה הפרק הבא והאם כבר נשלח היום
swap(':`היום: <b>פרק ${gem(info0.ch)}</b> (${info0.ch} מתוך 150)`)',
     ':`היום, יום ${HEB_DAYS[today.getDay()]} ${today.getDate()}.${today.getMonth()+1}: <b>פרק ${gem(info0.ch)}</b>${nxD&&nxI?`<br><span class="note">הבא, יום ${HEB_DAYS[nxD.getDay()]} ${nxD.getDate()}.${nxD.getMonth()+1}: פרק ${gem(nxI.ch)}</span>`:""}${tk.sent===ymd(today)?`<br><span class="note">✓ כבר נשלח היום</span>`:""}`)', "T4 יום, תאריך והפרק הבא")
swap('    let pre=false; if (!info0){', '    let nxD=null, nxI=null; for (let k=1;k<8&&!nxD;k++){ const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()+k), n=dtChapterFor(d); if (n&&!n.skip){ nxD=d; nxI=n; } }\n    let pre=false; if (!info0){', "T4 מתי הפרק הבא")
# האפליקציה נשארה פתוחה מאתמול בלילה → כשחוזרים אליה ביום חדש, המסך היומי נבנה מחדש
swap('/* ----- Nechamit series ----- */\nconst tkSamples={};', '/* import_studio: יום חדש – לבנות מחדש את המסך היומי (לא באמצע עריכת משימה) */\nlet tkDay=ymd(new Date());\n'
     'document.addEventListener("visibilitychange",()=>{ if (document.hidden||ymd(new Date())===tkDay) return; tkDay=ymd(new Date()); if (!$("dailyView").hidden&&$("tkWiz").hidden) dailyOpen(); });\n'
     '/* ----- Nechamit series ----- */\nconst tkSamples={};', "T3 רענון ביום חדש")

# ---------- 9. פינת שידוכים (בקשת נחמי, 14.12): הפרטים מסתדרים על רקע הזהב-סגול של דפי השידוכים ----------
# הרקע עם הלוגו המקורי: public/shidduch-bg.jpg (נוצר ב-production/2026-12-14-shidduch-page/bg-export.js)
swap('sample:{title:"בחור איכותי ומבוקש", text:"בחור ישיבה מצוין, בן 23, מתמיד ובעל מידות טובות.\\nמבית חם ומכובד.\\nמחפש בת תורה איכותית, שמחה ובעלת חסד.", phone:"לפרטים אצל נחמי"}',
     'sample:{title:"", text:"", phone:""}', "S1 בלי מודעת דוגמה בשידוכים (שלא תישלח בטעות)")
FRK = "Frank+Ruhl+Libre:wght@400;700&"                                     # כתוב פעמיים: הקישור וגיבוי ה-noscript שלו
if html.count(FRK) != 2:
    sys.exit("S2: שורת הגופנים של הסטודיו השתנתה")
html = html.replace(FRK, "Frank+Ruhl+Libre:wght@400;700;800&")
swap('document.fonts.load(\'600 16px Assistant\', "אבג")', 'document.fonts.load(\'600 16px Assistant\', "אבג"),\n  document.fonts.load(\'800 80px "Frank Ruhl Libre"\', "אבג"), document.fonts.load(\'700 60px "Frank Ruhl Libre"\', "אבג")', "S2 הגופן נטען לפני הציור")
swap('function render(){\n  const s=SECTIONS[cur], st=state[cur], th=THEMES[cur];', """/* import_studio: דף שידוך – שם, פרטים וטלפון על הרקע הקבוע. טופס ריק מציג רק מה לכתוב איפה, ואי אפשר לשלוח אותו. */
const shBg=new Image(); shBg.onload=()=>{ if (cur==="shidduchim") schedule(); }; shBg.src="../shidduch-bg.jpg";
document.fonts.addEventListener("loadingdone",()=>{ if (cur==="shidduchim") schedule(); }); /* הגופן הגיע מאוחר → מציירים שוב */
const shEmpty=()=>{ const t=state.shidduchim; return cur==="shidduchim"&&!t.title.trim()&&!t.text.trim()&&!t.img; };
const shStop=()=>shEmpty()?"קודם כותבים שם ופרטים":cur==="shidduchim"&&!shBg.naturalWidth?"הרקע עוד לא נטען. רגע, ומנסים שוב":"";
function renderShidduch(st){
  const c=document.createElement("canvas"); c.width=W; c.height=H; const ctx=c.getContext("2d"); ctx.direction="rtl"; ctx.textBaseline="middle"; ctx.textAlign="center";
  ctx.fillStyle="#371849"; ctx.fillRect(0,0,W,H); if (shBg.naturalWidth) ctx.drawImage(shBg,0,0,W,H);
  const FR='"Frank Ruhl Libre", serif', AS='Assistant, Arial, sans-serif', X=W/2, hint=shEmpty();
  const gold=(y,h)=>{ const g=ctx.createLinearGradient(0,y-h/2,0,y+h/2); g.addColorStop(.1,"#fffbe9"); g.addColorStop(.5,"#ffe6a6"); g.addColorStop(.9,"#e9b458"); return g; };
  const put=(t,y,fill)=>{ ctx.save(); ctx.shadowColor="rgba(25,5,35,.8)"; ctx.shadowBlur=12; ctx.shadowOffsetY=4; ctx.fillStyle=fill; ctx.fillText(t,X,y); ctx.restore(); };
  ctx.font=`700 40px ${AS}`; put("בס״ד",242,"#fff3d6");
  ctx.font=`800 152px ${FR}`; put("פינת השידוכים",345,gold(345,120));
  const title=hint?"שם מלא":st.title.trim(), text=hint?"גיל, עיסוק, רקע כללי":st.text.trim(), ph=hint?"טלפון למי להציע":st.phone.trim();
  const bottom=ph?1290:1400; let top=470; if (hint) ctx.globalAlpha=.55;
  if (st.img){ const k={dark:false,x:130,y:top,w:W-260,h:bottom-top}; drawContent(ctx,k,st); ctx.textAlign="center"; }
  else {
    const tf=title?fit(ctx,title,`800 {s}px ${FR}`,W-190,260,104,56,1.14,2):{size:0,lines:[]}, th=tf.lines.length*tf.size*1.14, gap=th&&text?44:0;
    const xf=text?fit(ctx,text,`700 {s}px ${AS}`,W-220,bottom-top-th-gap,64,30,1.4):{size:0,lines:[]}, xh=xf.lines.length*xf.size*1.4;
    let y=top+Math.max(0,(bottom-top-th-gap-xh)*.42);                     /* מעט מעל האמצע */
    ctx.font=`800 ${tf.size}px ${FR}`; tf.lines.forEach(l=>{ y+=tf.size*.57; put(l,y,gold(y,tf.size)); y+=tf.size*.57; }); y+=gap;
    ctx.font=`700 ${xf.size}px ${AS}`; xf.lines.forEach(l=>{ y+=xf.size*.7; put(l,y,"#fff8ea"); y+=xf.size*.7; });
  }
  if (ph){ const l=hint||/[\u0590-\u05ff]/.test(ph)?ph:"לפרטים: \u2066"+ph+"\u2069"; let z=66; do { ctx.font=`700 ${z}px ${FR}`; z-=2; } while (ctx.measureText(l).width>W-360&&z>32); put(l,1362,hint?"#fff8ea":gold(1362,66)); }
  ctx.globalAlpha=1;
  if (st.link) drawLinkBadge(ctx,W/2,1852,44); if (st.spk) drawSpeaker(ctx,100,1846,42);
  return c;
}
function render(){
  if (cur==="shidduchim") return renderShidduch(state.shidduchim);
  const s=SECTIONS[cur], st=state[cur], th=THEMES[cur];""", "S3 ציור דף השידוך")
swap('$("share").onclick=()=>{ const st=$("status"); if (!lastBlob)', '$("share").onclick=()=>{ const st=$("status"); if (shStop()){ st.textContent=shStop(); return; } if (!lastBlob)', "S4 דף ריק לא נשלח")
swap('  const st = $("status");\n  if (!lastBlob){ st.textContent = "רגע, התמונה עוד נבנית…"; return; }', '  const st = $("status"); if (shStop()){ st.textContent = shStop(); return; }\n  if (!lastBlob){ st.textContent = "רגע, התמונה עוד נבנית…"; return; }', "S4 דף ריק לא נשמר")
swap('  $("title").value = st.title; $("text").value = st.text; $("phone").value = st.phone;\n', """  $("title").value = st.title; $("text").value = st.text; $("phone").value = st.phone;
  { const sh=cur==="shidduchim"; /* import_studio: שמות השדות לפי המדור */
    $("shPages").hidden=!sh; document.querySelector('label[for="title"]').textContent=sh?"שם מלא":"כותרת (לא חובה)"; document.querySelector('label[for="text"]').textContent=sh?"פרטים בקצרה":"טקסט המודעה";
    document.querySelector('label[for="phone"]').textContent=sh?"טלפון למי להציע":"טלפון / פרטים ליצירת קשר (לא חובה)";
    $("title").placeholder=sh?"":"למשל: נמצא שעון יד"; $("text").placeholder=sh?"גיל, עיסוק, רקע כללי":"הדביקי כאן את המודעה כמו שקיבלת אותה"; }
""", "S5 שמות השדות")
swap('      <div id="tagWrap" hidden>', '      <a class="btn btn-ghost" id="shPages" href="../#/admin/library?q=שידוכים" hidden>📌 שני הדפים הקבועים של השידוכים</a>\n\n      <div id="tagWrap" hidden>', "S6 קישור לדפים הקבועים")

swap('location.hash==="#ready"?"ready":"home"', 'location.hash==="#ready"?"ready":location.hash==="#shidduchim"?"ads":"home"', "S7 קישור ישר לדף השידוך")

# ---------- C: תמלול שמקריס את הכרטיסייה בטלפון (נחמי, 15.12) ----------
# קריסת כרטיסייה לא נתפסת ב-JS, אז כל ניסיון חוזר לאותה קריסה. רושמים "רץ" לפני המנוע, ובטעינה הבאה – אם נשאר – עוברים למנוע קל
swap('try{ trKind=localStorage.getItem("trKind2")||"good"; trNoGpu=localStorage.getItem("trNoGpu2")==="1"; }catch(e){}',
     'try{ trKind=localStorage.getItem("trKind2")||((navigator.deviceMemory||8)<=4?"fast":"good"); trNoGpu=localStorage.getItem("trNoGpu2")==="1"; /* import_studio: טלפון עם מעט זיכרון מתחיל במהיר */\n'
     '  const ran=localStorage.getItem("trRun2"); if (ran){ localStorage.removeItem("trRun2"); window.trCrashed=ran; /* התמלול הקודם לא הסתיים: כנראה הכרטיסייה קרסה */\n'
     '    if (ran==="good"){ trNoGpu=true; trKind="fast"; localStorage.setItem("trNoGpu2","1"); localStorage.setItem("trKind2","fast"); } } }catch(e){}',
     "C1 זיהוי קריסה בתמלול הקודם")
swap('const segs=[]; let failed=false, cancelled=false, kind=trKind, errMsg="";\n  try{\n    if (kind==="good"){ if (trNoGpu) kind="fast"; else { say(',
     'const segs=[]; let failed=false, cancelled=false, kind=trKind, errMsg="";\n  const mark=k=>{ try{ localStorage.setItem("trRun2",k); }catch(e){} }; /* import_studio: מסמנים איזה מנוע רץ */\n  try{\n    if (kind==="good"){ if (trNoGpu) kind="fast"; else { mark("good"); say(',
     "C2 סימון לפני בדיקת המנוע")
swap('          const r=await trAsk({audio:pc.a.slice(),kind}', '          mark(kind); const r=await trAsk({audio:pc.a.slice(),kind}', "C3 סימון לפני כל חלק")
swap('  clearInterval(tick); fill.classList.remove("pulse"); $("vtransBar").hidden=true; $("vtrans").disabled=false; $("vtransCancel").hidden=true; trBusy=false;\n',
     '  try{ localStorage.removeItem("trRun2"); }catch(e){} /* import_studio: הסתיים בלי קריסה */\n  clearInterval(tick); fill.classList.remove("pulse"); $("vtransBar").hidden=true; $("vtrans").disabled=false; $("vtransCancel").hidden=true; trBusy=false;\n',
     "C4 ניקוי הסימון בסוף")
swap(':"מנוע כללי וקל יותר (בערך רבע ג\'יגה). עם יותר טעויות בעברית."; }',
     ':"מנוע כללי וקל יותר (בערך רבע ג\'יגה). עם יותר טעויות בעברית.";\n'
     '  if (window.trCrashed) $("vtrKindNote").textContent=(window.trCrashed==="good"?"⚠️ בפעם הקודמת המנוע המדויק היה כבד מדי לטלפון, אז עברנו למנוע המהיר. ":"⚠️ בפעם הקודמת התמלול נתקע בטלפון. אפשר לנסות שוב, לבחור את Gemini, או לכתוב את הכיתוב ביד. ")+$("vtrKindNote").textContent; } /* import_studio: הסבר אחרי קריסה */',
     "C5 הסבר אחרי קריסה")

# ---------- D: תמלול בענן דרך השרת שלנו (בקשה 15.12; המפתח של יודי בשרת, src/studio/cloud-tr.ts) ----------
# כשהשרת מוכן, הגשר מגדיר window.__cloudTr ושולח "cloudtr". מי שלא בחרה מנוע בעצמה (trKind3) עוברת לענן.
swap('trKill(); try{ localStorage.setItem("trKind2",k); }catch(e){} trKindUI();',
     'trKill(); try{ localStorage.setItem("trKind2",k); localStorage.setItem("trKind3",k); }catch(e){} trKindUI();', "D1 בחירה ידנית נזכרת")
swap('["gemini","Gemini של גוגל (הכי מדויק)"]', '["gemini",window.__cloudTr?"בענן – עובד בכל טלפון (מומלץ)":"Gemini של גוגל (הכי מדויק)"]', "D2 שם המנוע בענן")
swap('$("vtrKindNote").textContent=trKind==="gemini"?"',
     '$("vtrKindNote").textContent=trKind==="gemini"&&window.__cloudTr?"התמלול נעשה בענן, באינטרנט: עובד בכל טלפון, מהיר ומדויק בעברית. ההקלטה נשלחת לגוגל לתמלול.":trKind==="gemini"?"', "D3 הסבר על הענן")
swap('const on=trKind==="gemini"; $("gemBox").hidden=!on;', 'const on=trKind==="gemini"&&!window.__cloudTr; $("gemBox").hidden=!on;', "D4 בלי תיבת קוד כשיש ענן")
swap('if (!gemKey){ st.textContent="⚠️ קודם מדביקים', 'if (!gemKey&&!window.__cloudTr){ st.textContent="⚠️ קודם מדביקים', "D5 בלי קוד אישי – דרך השרת")
swap('async function gemAsk(part,signal){\n', 'async function gemAsk(part,signal){\n  if (!gemKey&&window.__cloudTr&&part.inlineData) return window.__cloudTr(part.inlineData.data,signal); /* import_studio: דרך השרת שלנו */\n', "D6 שליחה דרך השרת")
swap('const CH=16000*240;', 'const CH=16000*(gemKey?240:60); /* import_studio: דרך השרת – קטעים של דקה */', "D7 קטעים קטנים לשרת")
swap('$("gemClear").onclick=()=>{ gemKey=""; try{ localStorage.removeItem("gemKey"); }catch(e){} gemUI(); };',
     '$("gemClear").onclick=()=>{ gemKey=""; try{ localStorage.removeItem("gemKey"); }catch(e){} gemUI(); };\n'
     'window.addEventListener("cloudtr",()=>{ let ch=null; try{ ch=localStorage.getItem("trKind3"); }catch(e){} if (!ch&&!trBusy) trKind="gemini"; try{ trKindUI(); }catch(e){} }); /* import_studio: הענן מוכן → ברירת המחדל */',
     "D8 ברירת מחדל: ענן")

# ---------- E: גוגל לא מקבל mode:SMART יחד עם זמני מילים (נבדק 15.12) – גם בתמלול עם קוד אישי ----------
swap('wordTimestamp:true,mode:"SMART",', 'wordTimestamp:true,', "E1 בלי SMART")

# ---------- בדיקה אחרונה: לא נשאר שום רישום של sw / manifest של יודי ----------
for bad in ('register("sw.js")', 'href="manifest.json', 'accounts.google.com/gsi'): # דברים שאסור שיישארו
    if bad in html:
        sys.exit(f"נשאר בקובץ: {bad}")

OUT.parent.mkdir(exist_ok=True)                                          # יוצרים את התיקייה אם צריך
OUT.write_text(html, encoding="utf-8")                                   # כותבים
print("נכתב:", OUT, f"({len(html)//1024}KB)")
