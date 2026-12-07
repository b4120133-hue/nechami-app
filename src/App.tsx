// מפת המסכים של האפליקציה: איזו כתובת פותחת איזה מסך.
import { lazy, Suspense } from 'react';                          // טעינת מסכים רק כשצריך (פתיחה מהירה)
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'; // ניתוב לפי # (עובד ב-GitHub Pages בלי הגדרות)
import Home from './pages/Home';                                 // הבית נטען מיד – הוא המסך הראשון

const CornerPage = lazy(() => import('./pages/CornerPage'));    // מסך פינה – נטען כשנכנסים
const ItemPage = lazy(() => import('./pages/ItemPage'));        // מסך פריט – נטען כשנכנסים
const Advertise = lazy(() => import('./pages/Advertise'));      // טופס פרסום – נטען כשנכנסים
const LegacyCorner = lazy(() => import('./pages/LegacyCorner')); // קישורים ישנים מהאפליקציה הקודמת

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={<p className="note">טוען…</p>}>         {/* מה מוצג בשבריר השנייה של הטעינה */}
        <Routes>
          <Route path="/" element={<Home />} />                    {/* בית */}
          <Route path="/c/:id" element={<CornerPage />} />         {/* פינה */}
          <Route path="/i/:id" element={<ItemPage />} />           {/* פריט */}
          <Route path="/advertise" element={<Advertise />} />      {/* בקשת פרסום */}
          <Route path="/legacy/:n" element={<LegacyCorner />} />   {/* קישור ישן "1.1.N" → הפינה החדשה */}
          <Route path="*" element={<Navigate to="/" replace />} /> {/* כל כתובת אחרת → בית */}
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
