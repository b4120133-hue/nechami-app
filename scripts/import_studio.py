# מכניס את סטודיו העריכה של יודי (nechami-studio) לתוך המערכת, כמו שהוא (שלב א).
# הקוד של יודי לא משתנה – רק החלפות קטנות: כניסה עם כניסת הצוות של האפליקציה במקום חשבון גוגל, כפתור חזרה לאפליקציה,
# בלי קובץ התקנה ובלי sw משלו, קבצי pool/ מהאתר של יודי, וכפתורי כניסות/ספרייה/אישור שמובילים למסכים של האפליקציה.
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
YUDI = "https://b4120133-hue.github.io/nechami-studio/"                  # האתר של יודי: שם נמצאים pool/ ותמונת נחמית (נבדק: עונה עם CORS פתוח)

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
<style>html.stWait body{visibility:hidden}</style>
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
html = html.replace('"pool/', f'"{YUDI}pool/')                           # מהאתר של יודי (שם הן מתעדכנות)
left = re.findall(r"""['`]pool/""", html)                                # pool/ בגרש בודד או בגרש הפוך – לא מטופל
if left:
    sys.exit(f"נשארו כתובות pool/ יחסיות בצורה אחרת: {len(left)}")
print(f"✓ A5 {n} כתובות pool/ → {YUDI}pool/")
swap('const i=new Image(); i.onload=()=>{ imgCache[src]=i;',             # תמונה מ-pool שמצוירת על קנבס ונשלחת – צריך CORS, אחרת השמירה נחסמת
     'const i=new Image(); if (/^https:\\/\\/b4120133-hue\\.github\\.io\\//.test(src)) i.crossOrigin="anonymous"; i.onload=()=>{ imgCache[src]=i;',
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

# ---------- בדיקה אחרונה: לא נשאר שום רישום של sw / manifest של יודי ----------
for bad in ('register("sw.js")', 'href="manifest.json'):                # דברים שאסור שיישארו
    if bad in html:
        sys.exit(f"נשאר בקובץ: {bad}")

OUT.parent.mkdir(exist_ok=True)                                          # יוצרים את התיקייה אם צריך
OUT.write_text(html, encoding="utf-8")                                   # כותבים
print("נכתב:", OUT, f"({len(html)//1024}KB)")
