# הנחיה ל-Claude של יודי: הסרטונים של נחמית עולים גם לאפליקציה החדשה

(להדביק כמו שהוא בשיחה של Claude שמריץ את הצינור של נחמית. את הסוד שולחים ליודי בנפרד, לא בתוך ההנחיה ולא בריפו.)

---

מעכשיו, כל מה שאתה מפרסם בתיקייה `pool/` של הריפו nechami-studio מסונכרן גם לאפליקציה החדשה של נחמי (v2, על Supabase).
הסטודיו החדש קורא את הסדרות, הסרטונים והתשובות משם. בשלב הזה ממשיכים גם לעשות git push כמו היום, כי האתר הישן עדיין קורא מ-GitHub. זו רק תוספת. שום דבר קיים לא משתנה.

## הגדרה (פעם אחת)
1. הורד את הסקריפט לריפו:
   `curl -fsSL https://raw.githubusercontent.com/b4120133-hue/nechami-app/v2/pipeline/app_sync.py -o pool/tools/app_sync.py`
2. שמור את הסוד שיודי ייתן לך בקובץ מחוץ לריפו: `~/.nechami_pool_secret` (שורה אחת, בלי רווחים).
   **הסוד לא נכנס לריפו** (הוא ציבורי), לא לקובץ אחר בריפו ולא להודעות או לסיכום.
3. בדיקה בלי שינוי: `python3 pool/tools/app_sync.py --dry-run`
   - אמור להופיע `{'ok': True}` ומספר הקבצים שיעלו.
   - אם יש שגיאת רשת (הסביבה חוסמת את `iaexoqubblgancpjhbgz.supabase.co`), או `401` (הסוד לא נכון): עוצרים ומדווחים ליודי בשורה אחת. לא מנסים לעקוף.
4. סנכרון ראשון: `python3 pool/tools/app_sync.py`
5. עדכן את `pool/tools/PIPELINE.md` (commit ו-push כרגיל):
   - בסעיף **0. Setup** מוסיפים שורה:
     `- App sync: pool/ is mirrored to the new app (Supabase) with pool/tools/app_sync.py. The secret is in ~/.nechami_pool_secret (never in the repo).`
   - בסעיף **4e. Finish**, אחרי "commit and push", ובכל מקום אחר שבו הריצה עושה push לשינויים ב-pool/ (answers, requests.json, prune):
     `then run python3 pool/tools/app_sync.py (uploads new/changed files, removes deleted ones). If it fails, say so in one line of the summary – do not retry more than once.`
   - בסעיף **5. Report** מוסיפים: `one line: app sync ✓ / ✗`.

## בכל ריצה
אחרי ה-push האחרון של הריצה (וגם אחרי מחיקת סרטונים ישנים): `python3 pool/tools/app_sync.py`.

## כללים
- הסקריפט מעלה רק קבצים בשמות באנגלית (אותיות, ספרות, `_ . -`) ועד 50MB לקובץ. שם בעברית מדולג ומופיע בשורה "דילוג".
- הסקריפט לא מוחק יותר מ-80 קבצים בריצה אחת. אם הוא מבקש `--force`, לא מריצים את זה לבד: מדווחים ליודי.
- תמונות משפחה ותמונות פרטיות לא נכנסות ל-pool/, בדיוק כמו היום (גם האחסון באפליקציה פתוח לקריאה למי שיש לו את הכתובת).
- בקשות ואישורים של נחמי ממשיכים להגיע במייל כמו היום. המעבר שלהם לאפליקציה יבוא בהנחיה נפרדת.
