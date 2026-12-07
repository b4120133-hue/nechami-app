// הגדרות הבנייה של האפליקציה.
import { defineConfig } from 'vite';                 // כלי הבנייה
import react from '@vitejs/plugin-react';            // תמיכה ב-React

export default defineConfig({
  base: '/nechami-app/',                             // אותה כתובת כמו האפליקציה הקיימת – מי שהתקין לא מתקין מחדש
  plugins: [react()],                                // מפעיל את React
  build: {
    target: 'es2020',                                // תומך גם בטלפונים ישנים יחסית
    sourcemap: false,                                // בלי קבצי דיבאג בגרסה האמיתית (קטן יותר)
    rollupOptions: {
      input: {
        main: 'index.html',                          // האפליקציה
        crm: 'crm/index.html',                       // ניהול הלקוחות (האפליקציה של יודי, מחוברת למסד)
      },
    },
  },
});
