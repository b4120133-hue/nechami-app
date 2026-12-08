#!/usr/bin/env bash
# מכין את ענף השחרור release-v2 במאגר של יודי: main של היום + האפליקציה החדשה הבנויה מעליו.
# כשיודי ממזג את release-v2 ל-main – האפליקציה החדשה עולה באותה כתובת (GitHub Pages מגיש את main).
# לא נוגע ב-main עצמו, ולא מוחק כלום מ-main (yafa/, הסרטון, nechamit.jpg נשארים) – רק מחליף/מוסיף את קבצי האפליקציה.
# הרצה (מתיקיית v2):  bash scripts/release.sh
set -euo pipefail                                                     # עוצרים בכל שגיאה

V2="$(cd "$(dirname "$0")/.." && pwd)"                                # תיקיית האפליקציה החדשה
OLD="$V2/../repos/nechami-app"                                        # העותק המקומי של המאגר (ענף main)

cd "$V2" && npx tsc -b && npx vite build                              # בונים את האפליקציה
cd "$OLD"
git fetch -q origin                                                   # main העדכני של יודי
if git rev-parse -q --verify origin/release-v2 >/dev/null; then       # כבר יש ענף שחרור:
  git checkout -q -B release-v2 origin/release-v2                     # ממשיכים ממנו
  git merge -q --no-edit origin/main                                  # ומכניסים כל שינוי חדש של יודי ב-main
else
  git checkout -q -B release-v2 origin/main                           # פעם ראשונה: מתחילים בדיוק מ-main
fi
rm -rf assets crm studio                                              # קבצי בנייה קודמים (אם היו) – לא נוגע בשאר (ב-main של יודי אין תיקיות כאלה)
cp -r "$V2/dist/." .                                                  # מעתיקים את האפליקציה הבנויה מעל
git add -A
git commit -q -m "האפליקציה החדשה (v2) – בנייה מ-$(git -C "$V2" rev-parse --short HEAD)" || echo "אין שינוי"
git push -q origin release-v2                                         # רק ענף השחרור (שלנו) – אף פעם לא main, בלי דריסה
git checkout -q main                                                  # חוזרים ל-main המקומי
echo "מוכן: https://github.com/b4120133-hue/nechami-app/compare/main...release-v2"
