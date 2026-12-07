# מכניס את אפליקציית הלקוחות של יודי (nechami-lakochot) לתוך המערכת, כמו שהיא.
# הקוד של יודי לא משתנה – רק 4 תוספות קטנות: חיבור למסד, כפתור חזרה לאפליקציה, בלי קובץ התקנה ובלי sw משלו.
# להריץ שוב בכל פעם שיודי מעדכן את אפליקציית הלקוחות:  python scripts/import_crm.py
import pathlib, sys                                                      # קבצים, הודעות

sys.stdout.reconfigure(encoding="utf-8")                                 # עברית בחלון של Windows
V2 = pathlib.Path(__file__).resolve().parent.parent                      # תיקיית האפליקציה
SRC = V2.parent / "repos" / "nechami-lakochot" / "index.html"            # האפליקציה של יודי (העותק המקומי של המאגר שלו)
OUT = V2 / "crm" / "index.html"                                          # לאן נכנסת

html = SRC.read_text(encoding="utf-8")                                   # קוראים את הקובץ שלו

def swap(old, new, what):                                                # החלפה אחת, עם בדיקה שבאמת נמצא
    global html
    if html.count(old) != 1:                                             # לא נמצא / נמצא כמה פעמים → עוצרים (יודי שינה משהו)
        sys.exit(f"לא נמצא בדיוק פעם אחת: {what}")
    html = html.replace(old, new)

BRIDGE = """<script>
/* חיבור למסד (נוסף ע"י scripts/import_crm.py): האפליקציה של יודי מבקשת window.claude.use('db') –
   כאן "מבטיחים" לה את זה מיד, והחיבור האמיתי ל-Supabase נטען בקובץ crm/bridge.ts ומשלים את ההבטחה. */
window.__crmWait = [];
window.claude = { use: function (k) { return new Promise(function (r) { window.__crmWait.push([k, r]); }); } };
</script>
<script type="module" src="/src/crm/bridge.ts"></script>
"""
swap('<meta charset="utf-8">', '<meta charset="utf-8">\n' + BRIDGE, "תחילת head")          # 1. החיבור – לפני כל קוד אחר
swap('<link rel="manifest" href="manifest.json">\n', '', "manifest")                        # 2. ההתקנה היא של האפליקציה הראשית
swap("<script>if('serviceWorker' in navigator){addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{scope:'./'}).catch(()=>{}))}</script>\n",
     '', "רישום sw")                                                                          # 3. בלי sw נפרד (הראשי מטפל)
swap('<header id="hdr">\n',
     '<header id="hdr">\n  <a href="../#/" id="toApp" style="position:absolute;top:calc(10px + env(safe-area-inset-top));left:12px;'
     'color:var(--gold-l);font:700 14px Heebo,sans-serif;text-decoration:none;padding:6px 10px;border:1px solid var(--goldline);'
     'border-radius:999px;z-index:5">↩ לאפליקציה</a>\n', "כותרת")                               # 4. כפתור חזרה לאפליקציה הראשית
swap('<title>הקהילה של נחמי – ניהול לקוחות</title>', '<title>לקוחות · הקהילה של נחמי</title>', "כותרת חלון")
swap("const timer=setTimeout(fallback,10000);", "const timer=setTimeout(fallback,120000);",
     "המתנה למסד")                                                                            # 5. קליטה חלשה: מחכים למסד (הגשר תמיד עונה) ולא עוברים לעותק הישן בטלפון

OUT.parent.mkdir(exist_ok=True)                                          # יוצרים את התיקייה אם צריך
OUT.write_text(html, encoding="utf-8")                                   # כותבים
print("נכתב:", OUT, f"({len(html)//1024}KB)")
