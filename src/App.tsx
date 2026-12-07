// מפת המסכים של האפליקציה: איזו כתובת פותחת איזה מסך.
import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react'; // טעינת מסכים רק כשצריך (פתיחה מהירה)
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'; // ניתוב לפי # (עובד ב-GitHub Pages בלי הגדרות)
import Home from './pages/Home';                                 // הבית נטען מיד – הוא המסך הראשון
import { AuthProvider } from './lib/auth';                       // מי מחובר (קהל / נחמי / עורך)
import { LinkNotice } from './components/LinkNotice';           // הודעה כשקישור כניסה ישן

// מסך שנטען בעצלתיים. אם הקובץ שלו כבר לא קיים בשרת (עלתה גרסה חדשה בזמן שהאפליקציה פתוחה) –
// טוענים את הדף מחדש פעם אחת, וכך מקבלים את הגרסה החדשה במקום מסך לבן.
const RELOADED = 'nm2:chunkReload';                              // מתי טענו מחדש בגלל זה בפעם האחרונה
function page(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() => load().catch((err) => {
    let last = 0;                                                // הטעינה-מחדש הקודמת
    try { last = Number(sessionStorage.getItem(RELOADED)) || 0; } catch { /* זיכרון חסום */ }
    if (Date.now() - last > 30_000) {                            // לא טענו מחדש בחצי הדקה האחרונה (מונע לולאה בלי רשת)
      try { sessionStorage.setItem(RELOADED, String(Date.now())); } catch { /* זיכרון חסום */ }
      location.reload();                                         // טוענים מחדש → גרסה עדכנית
      return new Promise<never>(() => {});                       // ובינתיים "טוען…"
    }
    throw err;                                                   // כבר ניסינו – מציגים הודעה (למטה)
  }));
}

class Oops extends Component<{ children: ReactNode }, { failed: boolean }> { // רשת ביטחון: תקלה במסך → הודעה, לא מסך לבן
  state = { failed: false };                                     // עדיין לא נכשל
  static getDerivedStateFromError() { return { failed: true }; } // משהו נשבר בציור המסך
  render() {
    if (!this.state.failed) return this.props.children;          // הכול תקין – מציגים כרגיל
    return (
      <main className="page">
        <p className="note">אין חיבור כרגע, או שהמסך לא נטען.</p>  {/* הסבר קצר */}
        <button className="btn wide" onClick={() => location.reload()}>לנסות שוב</button> {/* טעינה מחדש */}
        <p className="note"><a href="#/" onClick={() => setTimeout(() => location.reload())}>לדף הבית</a></p> {/* או חזרה לבית */}
      </main>
    );
  }
}

const CornerPage = page(() => import('./pages/CornerPage'));    // מסך פינה
const ItemPage = page(() => import('./pages/ItemPage'));        // מסך פריט
const Advertise = page(() => import('./pages/Advertise'));      // "פרסום בקהילה" – כל הטפסים
const RequestForm = page(() => import('./pages/RequestForm'));  // טופס אחד
const LegacyCorner = page(() => import('./pages/LegacyCorner')); // קישורים ישנים מהאפליקציה הקודמת
const Login = page(() => import('./pages/Login'));              // כניסת צוות
const Review = page(() => import('./pages/admin/Review'));      // מחכה לאישור (נחמי)
const Upload = page(() => import('./pages/admin/Upload'));      // להעלות (צוות)
const Library = page(() => import('./pages/admin/Library'));    // ספרייה (צוות)
const Requests = page(() => import('./pages/admin/Requests'));  // בקשות מהקהל (נחמי)
const Stats = page(() => import('./pages/admin/Stats'));        // כמה נכנסו (נחמי)
const Team = page(() => import('./pages/admin/Team'));          // צוות + קישורי כניסה בוואטסאפ

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <LinkNotice />
        <Oops>                                                    {/* תקלה → הודעה עם "לנסות שוב" */}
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
            <Route path="*" element={<Navigate to="/" replace />} /> {/* כל כתובת אחרת → בית */}
          </Routes>
        </Suspense>
        </Oops>
      </HashRouter>
    </AuthProvider>
  );
}
