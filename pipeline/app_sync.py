#!/usr/bin/env python3
# app_sync.py – מסנכרן את תיקיית pool/ של יודי לאחסון של אפליקציית "הקהילה של נחמי" (במקום / בנוסף ל-git push).
# מקומו בריפו של יודי: pool/tools/app_sync.py. מריצים מתיקיית הריפו:  python3 pool/tools/app_sync.py   (או --dry-run לבדיקה בלי שינוי)
# מה הוא עושה: משווה את pool/ המקומי למה שכבר באפליקציה → מעלה קבצים חדשים/שהשתנו → מוחק באפליקציה קבצים שנמחקו כאן (סרטונים ישנים).
# הסוד: משתנה הסביבה POOL_SYNC_SECRET, או קובץ ~/.nechami_pool_secret. לעולם לא בריפו (הוא ציבורי) ולא בהודעות.
# רק ספריות שמגיעות עם Python (בלי התקנות).
import json, os, sys, urllib.request, urllib.error, pathlib  # ספריות מובנות בלבד

try: sys.stdout.reconfigure(encoding="utf-8", errors="replace")       # עברית ו-✓ גם בחלון של Windows (שלא ייפול באמצע)
except Exception: pass                                                 # סביבה בלי reconfigure – ממשיכים

FN = "https://iaexoqubblgancpjhbgz.supabase.co/functions/v1/pool-sync"  # פונקציית השרת של האפליקציה
SKIP_DIRS = {"tools", "src"}                                           # כלים ומקורות זמניים – לא עולים
SKIP_FILES = {"lock.json"}                                             # קובץ הנעילה של הריצה – לא עולה
EXT = {"mp4", "jpg", "jpeg", "png", "webp", "json", "mp3", "m4a", "wav"}  # מה שהאפליקציה מקבלת (כמו בשרת)
MAX_REMOVE = 80                                                        # בטיחות: לא מוחקים יותר מזה בריצה אחת (אלא עם --force)
DRY = "--dry-run" in sys.argv                                          # בדיקה בלי שינוי
FORCE = "--force" in sys.argv                                          # לאפשר מחיקה גדולה

def secret():                                                          # קורא את הסוד (בלי להדפיס אותו)
    s = os.environ.get("POOL_SYNC_SECRET", "").strip()                 # קודם ממשתנה סביבה
    p = pathlib.Path.home() / ".nechami_pool_secret"                   # ואם אין – מקובץ בבית
    if not s and p.exists(): s = p.read_text(encoding="utf-8").strip()
    if not s: sys.exit("אין סוד: להגדיר POOL_SYNC_SECRET או ליצור ~/.nechami_pool_secret")
    return s

SECRET = secret()                                                      # פעם אחת

def call(action, **kw):                                                # קריאה לפונקציית השרת
    body = json.dumps({"action": action, **kw}).encode()               # גוף הבקשה
    rq = urllib.request.Request(FN, data=body, method="POST", headers={"Content-Type": "application/json", "x-pool-secret": SECRET})
    try:
        with urllib.request.urlopen(rq, timeout=120) as r: return json.loads(r.read())  # תשובה
    except urllib.error.HTTPError as e:                                # השרת סירב – מראים למה (בלי הסוד)
        sys.exit(f"השרת החזיר {e.code}: {e.read()[:300].decode('utf-8', 'replace')}")

def ok_path(rel):                                                      # האם הקובץ עולה (כמו הבדיקה בשרת)
    parts = rel.split("/")
    if len(parts) > 4 or parts[0] in SKIP_DIRS or rel in SKIP_FILES: return False   # עמוק מדי / תיקייה שלא עולה
    if not all(p and (p[0].isascii() and (p[0].isalnum() or p[0] == "_")) and all(c.isascii() and (c.isalnum() or c in "_.-") for c in p) and ".." not in p for p in parts):
        return False                                                   # רק אותיות לטיניות, ספרות, _ . -  (שם בעברית – לא עולה)
    return rel.rsplit(".", 1)[-1].lower() in EXT                       # סיומת מוכרת

def put(url, path, ctype):                                             # שליחת קובץ לכתובת ההעלאה
    data = path.read_bytes()                                           # הקובץ (עד 50MB)
    cache = "max-age=60" if ctype == "application/json" else "max-age=86400"  # רשימות מתעדכנות מהר; סרטונים לא משתנים
    rq = urllib.request.Request(url, data=data, method="PUT", headers={"Content-Type": ctype, "cache-control": cache, "x-upsert": "true"})
    with urllib.request.urlopen(rq, timeout=600) as r: r.read()        # מחכים לאישור

def main():
    root = pathlib.Path("pool")                                        # מריצים מתיקיית הריפו
    if not (root / "requests.json").exists(): sys.exit("לא נמצאה pool/requests.json – להריץ מתיקיית הריפו nechami-studio")
    print("בדיקת חיבור:", call("ping"))                               # {"ok": true}
    remote = {f["path"]: f["size"] for f in call("list")["files"]}    # מה כבר באפליקציה
    local, skipped = {}, []                                            # מה יש כאן
    for f in root.rglob("*"):
        if not f.is_file(): continue
        rel = f.relative_to(root).as_posix()                           # הנתיב בתוך pool/
        if ok_path(rel): local[rel] = f
        elif rel.split("/")[0] not in SKIP_DIRS and rel not in SKIP_FILES: skipped.append(rel)
    big = [r for r, f in local.items() if f.stat().st_size > 50 * 1024 * 1024]  # מעל 50MB – האפליקציה לא מקבלת
    for r in big: print("⚠️ גדול מ-50MB, לא עולה:", r); local.pop(r)
    up = sorted(r for r, f in local.items() if r.endswith(".json") or remote.get(r) != f.stat().st_size)  # חדש / גודל אחר / רשימה
    gone = sorted(r for r in remote if r not in local)                 # נמחק כאן → נמחק שם
    print(f"להעלות: {len(up)} · למחוק: {len(gone)} · דילוג (שם לא באנגלית/סוג לא נתמך): {len(skipped)}")
    for r in skipped[:10]: print("  דילוג:", r)
    if DRY: return print("--dry-run: לא שונה כלום")
    media = [r for r in up if not r.endswith(".json")]                 # קודם הסרטונים והתמונות,
    lists = [r for r in up if r.endswith(".json")]                     # ורק אחריהם הרשימות (שלא תופיע ברשימה סרטון שעוד לא עלה)
    for batch_src in (media, lists):
        for i in range(0, len(batch_src), 50):
            batch = batch_src[i:i + 50]
            s = call("sign", paths=batch)                              # כתובות העלאה
            for r in batch:
                put(s["urls"][r], local[r], s["types"][r]); print("✓", r)
    if gone:
        if len(gone) > MAX_REMOVE and not FORCE: print(f"⚠️ {len(gone)} קבצים למחיקה – יותר מ-{MAX_REMOVE}. לא נמחק כלום. לבדוק, ואז להריץ עם --force"); return
        for i in range(0, len(gone), 100): print("נמחקו:", call("remove", paths=gone[i:i + 100])["removed"])
    print("✓ הסנכרון הסתיים")

if __name__ == "__main__":
    main()
