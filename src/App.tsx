// מפת המסכים של האפליקציה: איזו כתובת פותחת איזה מסך.
import { lazy, Suspense } from 'react';                          // טעינת מסכים רק כשצריך (פתיחה מהירה)
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'; // ניתוב לפי # (עובד ב-GitHub Pages בלי הגדרות)
import Home from './pages/Home';                                 // הבית נטען מיד – הוא המסך הראשון
import { AuthProvider } from './lib/auth';                       // מי מחובר (קהל / נחמי / עורך)
import { LinkNotice } from './components/LinkNotice';           // הודעה כשקישור כניסה ישן
import { LoadBoundary } from './components/LoadFailed';         // מסך שלא נטען → הודעה עם רענון (לא מסך ריק)

const CornerPage = lazy(() => import('./pages/CornerPage'));    // מסך פינה
const ItemPage = lazy(() => import('./pages/ItemPage'));        // מסך פריט
const Advertise = lazy(() => import('./pages/Advertise'));      // "פרסום בקהילה" – כל הטפסים
const RequestForm = lazy(() => import('./pages/RequestForm'));  // טופס אחד
const LegacyCorner = lazy(() => import('./pages/LegacyCorner')); // קישורים ישנים מהאפליקציה הקודמת
const Login = lazy(() => import('./pages/Login'));              // כניסת צוות
const Review = lazy(() => import('./pages/admin/Review'));      // מחכה לאישור (נחמי)
const Upload = lazy(() => import('./pages/admin/Upload'));      // להעלות (צוות)
const Library = lazy(() => import('./pages/admin/Library'));    // ספרייה (צוות)
const Requests = lazy(() => import('./pages/admin/Requests'));  // בקשות מהקהל (נחמי)
const Stats = lazy(() => import('./pages/admin/Stats'));        // כמה נכנסו (נחמי)
const Team = lazy(() => import('./pages/admin/Team'));          // צוות + קישורי כניסה בוואטסאפ
const Help = lazy(() => import('./pages/admin/Help'));          // "איך זה עובד" – הסבר לצוות

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <LinkNotice />
        <LoadBoundary>                                            {/* אם טעינת מסך נכשלה – הודעה ברורה במקום מסך ריק */}
        <Suspense fallback={<p className="note">טוען…</p>}>       {/* מה מוצג בשבריר השנייה של הטעינה */}
          <Routes>
            <Route path="/" element={<Home />} />                  {/* בית */}
            <Route path="/c/:id" element={<CornerPage />} />       {/* פינה */}
            <Route path="/i/:id" element={<ItemPage />} />         {/* פריט */}
            <Route path="/publish" element={<Advertise />} />      {/* פרסום בקהילה */}
            <Route path="/publish/:kind" element={<RequestForm />} /> {/* טופס */}
            <Route path="/advertise" element={<Navigate to="/publish" replace />} /> {/* כתובת ישנה */}
            <Route path="/legacy/:n" element={<LegacyCorner />} /> {/* קישור ישן "1.1.N" → הפינה החדשה */}
            <Route path="/login" element={<Login />} />            {/* כניסת צוות */}
            <Route path="/admin/review" element={<Review />} />    {/* צוות */}
            <Route path="/admin/upload" element={<Upload />} />
            <Route path="/admin/library" element={<Library />} />
            <Route path="/admin/requests" element={<Requests />} />
            <Route path="/admin/stats" element={<Stats />} />
            <Route path="/admin/team" element={<Team />} />          {/* צוות */}
            <Route path="/admin/help" element={<Help />} />          {/* איך זה עובד (בתוכו StaffOnly) */}
            <Route path="*" element={<Navigate to="/" replace />} /> {/* כל כתובת אחרת → בית */}
          </Routes>
        </Suspense>
        </LoadBoundary>
      </HashRouter>
    </AuthProvider>
  );
}
