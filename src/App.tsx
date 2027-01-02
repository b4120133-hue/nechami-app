// מפת המסכים של האפליקציה: איזו כתובת פותחת איזה מסך.
import { BottomBar } from './components/BottomBar';               // הסרגל התחתון
import { lazy, Suspense, useEffect, type ComponentType } from 'react'; // טעינת מסכים רק כשצריך (פתיחה מהירה)
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'; // ניתוב לפי # (עובד ב-GitHub Pages בלי הגדרות)
import Home from './pages/Home';                                 // הבית נטען מיד – הוא המסך הראשון
import { AuthProvider, useAuth } from './lib/auth';                       // מי מחובר (קהל / נחמי / עורך)
import { LinkNotice } from './components/LinkNotice';           // הודעה כשקישור כניסה ישן
import { LoadBoundary } from './components/LoadFailed';         // מסך שלא נטען → הודעה עם רענון (לא מסך ריק)

// מסך שנטען בעצלתיים. אם הקובץ שלו כבר לא קיים בשרת (עלתה גרסה חדשה בזמן שהאפליקציה פתוחה) –
// טוענים את הדף מחדש פעם אחת, וכך מקבלים את הגרסה החדשה במקום מסך לבן.
const RELOADED = 'nm2:chunkReload';                              // מתי טענו מחדש בגלל זה בפעם האחרונה
function page(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() => load().catch((err) => {
    let last = 0;                                                // הטעינה-מחדש הקודמת
    try { last = Number(sessionStorage.getItem(RELOADED)) || 0; } catch { /* זיכרון חסום */ }
    if (navigator.onLine !== false && Date.now() - last > 30_000) { // יש רשת (בלי רשת רענון לא יעזור – רק יקפיץ את המסך), ולא טענו מחדש בחצי הדקה האחרונה (מונע לולאה)
      try { sessionStorage.setItem(RELOADED, String(Date.now())); } catch { /* זיכרון חסום */ }
      location.reload();                                         // טוענים מחדש → גרסה עדכנית
      return new Promise<never>(() => {});                       // ובינתיים "טוען…"
    }
    throw err;                                                   // כבר ניסינו – מציגים הודעה (למטה)
  }));
}


const CornerPage = page(() => import('./pages/CornerPage'));    // מסך פינה
const New = page(() => import('./pages/New'));                  // כל מה שחדש
const ItemPage = page(() => import('./pages/ItemPage'));        // מסך פריט
const Advertise = page(() => import('./pages/Advertise'));      // "פרסום בקהילה" – כל הטפסים
const RequestForm = page(() => import('./pages/RequestForm'));  // טופס אחד
const Liked = page(() => import('./pages/Liked'));              // השמורים שלי (לבבות)
const ShareIn = page(() => import('./pages/ShareIn'));          // שיתוף לאפליקציה מהגלריה
const LegacyCorner = page(() => import('./pages/LegacyCorner')); // קישורים ישנים מהאפליקציה הקודמת
const Install = page(() => import('./pages/Install'));          // "להוריד את האפליקציה" – הקישור לסטטוס
const Go = page(() => import('./pages/Go'));                    // מעבר לוואטסאפ מקישור בסטטוס (ציבורי)
const Login = page(() => import('./pages/Login'));              // כניסת צוות
const Today = page(() => import('./pages/admin/Today'));        // היום שלי (נחמי)
const Review = page(() => import('./pages/admin/Review'));      // מחכה לאישור (נחמי)
const Upload = page(() => import('./pages/admin/Upload'));      // להעלות (צוות)
const Library = page(() => import('./pages/admin/Library'));    // ספרייה (צוות)
const Requests = page(() => import('./pages/admin/Requests'));  // בקשות מהקהל (נחמי)
const Stats = page(() => import('./pages/admin/Stats'));        // כמה נכנסו (נחמי)
const Weekly = page(() => import('./pages/admin/Weekly'));      // סיכום שבועי (נחמי)
const WaLink = page(() => import('./pages/admin/WaLink'));      // קישור לסטטוס (צוות)
const DailyPoster = page(() => import('./pages/admin/DailyPoster')); // מזג אוויר – דף יומי
const Shabbat = page(() => import('./pages/admin/Shabbat'));    // זמני שבת – פוסטר לסטטוס (צוות)
const Raffle = page(() => import('./pages/Raffle'));          // הגרלה (ציבורי)
const RaffleAdmin = page(() => import('./pages/admin/RaffleAdmin')); // ניהול ההגרלה
const Sort = page(() => import('./pages/admin/Sort'));          // למיון (נחמי)
const SortUpload = page(() => import('./pages/admin/SortUpload')); // העלאה למיון (יודי)
const RecipeNew = page(() => import('./pages/admin/RecipeNew')); // מתכון חדש בתבנית (AI)
const ComplimentNew = page(() => import('./pages/admin/ComplimentNew')); // מחמאה במסגרת (AI)
const Backup = page(() => import('./pages/admin/Backup'));      // גיבוי לדרייב
const Team = page(() => import('./pages/admin/Team'));          // צוות + קישורי כניסה בוואטסאפ

// מכינים מראש ברקע (אחרי שהבית כבר מוצג) את המסכים הבאים, כדי שלחיצה תפתח אותם מיד.
function WarmUp() {
  const { role } = useAuth();                                    // קהל / עורך / נחמי
  useEffect(() => {
    const t = setTimeout(() => {                                 // לא מתחרה בפתיחה עצמה
      Promise.all([import('./pages/New'), import('./pages/CornerPage'), import('./pages/ItemPage'), ...(role ? [import('./lib/warm').then((m) => m.warm(role))] : [])])
        .catch(() => {});                                        // אין רשת – ייטען בלחיצה, כרגיל
    }, 1200);
    return () => clearTimeout(t);
  }, [role]);
  return null;                                                   // לא מציג כלום
}

// תוספת שאינה מסך (חלון קופץ / תזכורת): אם הקובץ שלה לא נטען (אין קליטה, או שעלתה גרסה חדשה) – פשוט לא מוצגת.
// בלי זה, תוספת אחת שלא נטענה הייתה מפילה את כל האפליקציה למסך לבן.
const Nothing = () => null;                                       // "כלום" – במקום תוספת שלא נטענה
function extra(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() => load().catch(() => ({ default: Nothing }))); // נכשל → כלום, והאפליקציה ממשיכה כרגיל
}
const BackupNudge = extra(() => import('./components/BackupNudge')); // נטען רק לצוות
const ProNudge = extra(() => import('./components/ProNudge'));      // ליודי: "נא לשדרג ל-Pro"
const PrayerPopup = extra(() => import('./components/PrayerPopup')); // בכניסה: "שמות לתפילה בקברי צדיקים"
const PRAYER_POP_ON = false;                                       // חלון "שמות לתפילה" בכניסה: כבוי (בקשת המפעיל 2.1 – נחמי כבר חזרה מקברי צדיקים; במקומו קופצת ההגרלה). להחזיר: true
const RafflePopup = extra(() => import('./components/RafflePopup')); // לקהל: "יש הגרלה – תשתפי ותקבלי כרטיסים"
function Nudge() { const { role } = useAuth(); return role === 'admin' ? <Suspense fallback={null}><ProNudge /><BackupNudge /></Suspense> : null; }

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <LinkNotice />
        <Nudge />                                                {/* ליודי: "צריך לגבות" */}
        {PRAYER_POP_ON && <Suspense fallback={null}><PrayerPopup /></Suspense>} {/* בכניסה: שמות לתפילה – כבויה כרגע */}
        <Suspense fallback={null}><RafflePopup /></Suspense>      {/* לקהל: חלון הגרלה בכניסה הראשונה */}
        <WarmUp />
        <LoadBoundary>                                            {/* אם טעינת מסך נכשלה – הודעה ברורה במקום מסך ריק */}
        <Suspense fallback={<p className="note">טוען…</p>}>       {/* מה מוצג בשבריר השנייה של הטעינה */}
          <Routes>
            <Route path="/" element={<Home />} />                  {/* בית */}
            <Route path="/c/:id" element={<CornerPage />} />       {/* פינה */}
            <Route path="/new" element={<New />} />                {/* חדש */}
            <Route path="/i/:id" element={<ItemPage />} />         {/* פריט */}
            <Route path="/liked" element={<Liked />} />          {/* השמורים שלי */}
            <Route path="/share" element={<ShareIn />} />        {/* שיתוף מהגלריה */}
            <Route path="/publish" element={<Advertise />} />      {/* פרסום בקהילה */}
            <Route path="/publish/:kind" element={<RequestForm />} /> {/* טופס */}
            <Route path="/advertise" element={<Navigate to="/publish" replace />} /> {/* כתובת ישנה */}
            <Route path="/legacy/:n" element={<LegacyCorner />} /> {/* קישור ישן "1.1.N" → הפינה החדשה */}
            <Route path="/install" element={<Install />} />        {/* להוריד את האפליקציה */}
            <Route path="/go" element={<Go />} />                  {/* קישור סטטוס → וואטסאפ (סופר לחיצה) */}
            <Route path="/login" element={<Login />} />            {/* כניסת צוות */}
            <Route path="/admin/today" element={<Today />} />      {/* היום שלי */}
            <Route path="/admin/review" element={<Review />} />    {/* צוות */}
            <Route path="/admin/upload" element={<Upload />} />
            <Route path="/admin/library" element={<Library />} />
            <Route path="/admin/requests" element={<Requests />} />
            <Route path="/admin/stats" element={<Stats />} />
            <Route path="/admin/weekly" element={<Weekly />} />      {/* סיכום שבועי */}
            <Route path="/admin/wa-link" element={<WaLink />} />     {/* קישור לסטטוס */}
            <Route path="/admin/shabbat" element={<Shabbat />} />    {/* זמני שבת */}
            <Route path="/admin/weather" element={<DailyPoster />} /> {/* מזג אוויר */}
            <Route path="/raffle" element={<Raffle />} />          {/* הגרלה */}
            <Route path="/admin/raffle" element={<RaffleAdmin />} />
            <Route path="/admin/backup" element={<Backup />} />
            <Route path="/admin/recipe-new" element={<RecipeNew />} /> {/* מתכון חדש */}
            <Route path="/admin/compliment-new" element={<ComplimentNew />} /> {/* מחמאה חדשה */}
            <Route path="/admin/sort" element={<Sort />} />          {/* למיון */}
            <Route path="/admin/sort-upload" element={<SortUpload />} /> {/* העלאה למיון */}
            <Route path="/admin/team" element={<Team />} />          {/* צוות */}
            <Route path="*" element={<Navigate to="/" replace />} /> {/* כל כתובת אחרת → בית */}
          </Routes>
        </Suspense>
        </LoadBoundary>
        <BottomBar />                                             {/* הסרגל התחתון: דף הבית, השמורים ועוד */}
      </HashRouter>
    </AuthProvider>
  );
}
