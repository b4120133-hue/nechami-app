#!/usr/bin/env bash
# מעדכן את אתר הבדיקה הנפרד: https://s0504850418-ux.github.io/nechami-app/
# זה מאגר נפרד בחשבון GitHub של סביון. הוא לא נוגע באתר של יודי ולא במאגר שלו.
# אתר הבדיקה עובד מול אותו מסד אמיתי (Supabase). כניסות שם לא נספרות בסטטיסטיקה.
# מה לא עובד שם: העלאה לדרייב, פרסום והורדה. החיבור לגוגל מאושר רק לכתובת של יודי.
# הרצה (מתיקיית v2):  bash scripts/test-site.sh
set -euo pipefail                                                     # עוצרים בכל שגיאה

V2="$(cd "$(dirname "$0")/.." && pwd)"                                # תיקיית האפליקציה החדשה
TMP="$(mktemp -d)"                                                    # תיקייה זמנית לעותק של אתר הבדיקה

cd "$V2" && npx tsc -b && npx vite build                              # בונים את האפליקציה
git clone -q https://github.com/s0504850418-ux/nechami-app.git "$TMP/site" # מורידים את אתר הבדיקה הנוכחי
cd "$TMP/site"
git rm -rq --ignore-unmatch . >/dev/null                              # מנקים את הבנייה הקודמת (רק במאגר הבדיקה)
cp -r "$V2/dist/." . && touch .nojekyll                               # מעתיקים את הבנייה החדשה; ‎.nojekyll = להגיש את הקבצים כמו שהם
git add -A
git -c user.name="s0504850418-ux" -c user.email="s0504850418-ux@users.noreply.github.com" \
  commit -q -m "אתר בדיקה – בנייה מ-$(git -C "$V2" rev-parse --short HEAD)" || echo "אין שינוי"
git push -q origin main                                               # GitHub Pages מעדכן תוך דקה בערך
rm -rf "$TMP"                                                         # מנקים את התיקייה הזמנית
echo "מוכן: https://s0504850418-ux.github.io/nechami-app/"
