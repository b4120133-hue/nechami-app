// סביבת הניסיון: אותה אפליקציה בדיוק, עם "שומר" שלא נותן לשום שמירה לצאת מהמחשב.
// הרצה: npm run demo. נבנה לתיקייה נפרדת (dist-demo) ורץ בכתובת מקומית – לא נוגע בגרסה האמיתית.
import { defineConfig, mergeConfig } from 'vite';
import { readFileSync } from 'node:fs';
import base from './vite.config.ts';                        // ההגדרות של האפליקציה האמיתית
import { SUPABASE_URL } from './src/config.ts';             // כתובת המסד – לשומר

const guard = readFileSync(new URL('./demo/guard.js', import.meta.url), 'utf8').replace('__SUPABASE_URL__', SUPABASE_URL);

export default mergeConfig(base, defineConfig({
  plugins: [{
    name: 'nm-demo-guard',
    transformIndexHtml: { order: 'post', handler: () => [{ tag: 'meta', attrs: { charset: 'UTF-8' }, injectTo: 'head-prepend' as const }, { tag: 'script', children: guard, injectTo: 'head-prepend' as const }] }, // ראשון בכל דף (אחרי הגדרת העברית), לפני כל קוד
  }],
  build: { outDir: 'dist-demo', emptyOutDir: true },        // תיקייה נפרדת
  preview: { port: 5400, strictPort: true, host: 'localhost' }, // רק מהמחשב הזה
}));
