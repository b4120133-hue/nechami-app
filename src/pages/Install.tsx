// מסך "להוריד את האפליקציה" (#/install) – הקישור שמדביקים בסטטוס. מזהה את הטלפון ומראה בדיוק מה ללחוץ.
// מתוך וואטסאפ אי אפשר להתקין (זה דפדפן פנימי), ולכן קודם מעבירים לכרום / ספארי.
import { Link } from 'react-router-dom';                         // מעבר בין מסכים
import { useSyncExternalStore } from 'react';                    // מצב ההתקנה משתנה בזמן אמת
import { TopBar } from '../components/TopBar';                   // כותרת
import { InstallButton } from '../components/InstallButton';    // הכפתור + ההסבר הקיים
import { chromeIntent, inApp, insideChatApp, installState, onInstallChange, rememberAfterInstall } from '../lib/install';

export default function Install() {
  const st = useSyncExternalStore(onInstallChange, installState); // מה אפשר בטלפון הזה
  const chat = insideChatApp();                                   // נפתח מתוך וואטסאפ?
  rememberAfterInstall('/');                                      // אחרי ההתקנה – פותחים בבית
  return (
    <>
      <TopBar title="להוריד את האפליקציה" />
      <main className="page" style={{ paddingTop: 14 }}>
        <h2 className="section-title">הקהילה של נחמי – אצלך בטלפון 💜</h2>
        <p className="body-text">מתכונים מלאים, קופונים של המפרסמים, הגרלות וטפסים – הכול במקום אחד, עם אייקון במסך הבית.</p>

        {inApp() || st === 'hidden' && !chat ? (                  // כבר מותקן (או מחשב)
          <>
            <p className="note">{inApp() ? 'האפליקציה כבר מותקנת אצלך ✓' : 'פותחים את הקישור הזה בטלפון כדי להוריד את האפליקציה.'}</p>
            <Link to="/" className="btn wide">לאפליקציה</Link>
          </>
        ) : chat === 'android' ? (                                // וואטסאפ באנדרואיד → כרום
          <>
            <p className="note">מתוך וואטסאפ אי אפשר להוריד. לוחצים כאן – הדף ייפתח בכרום, ושם מורידים:</p>
            <a className="btn wide" href={chromeIntent()}>לפתוח בכרום</a>
            <p className="note small">לא נפתח? לוחצים על ⋮ למעלה ← „פתיחה בדפדפן”.</p>
          </>
        ) : chat === 'ios' ? (                                    // וואטסאפ באייפון → ספארי
          <ol className="note">
            <li>לוחצים על ⋯ או על סמל המצפן 🧭 בפינה ← „פתיחה ב-Safari”.</li>
            <li>ב-Safari לוחצים על כפתור השיתוף ⬆️.</li>
            <li>גוללים ובוחרים „הוספה למסך הבית” ← „הוספה”.</li>
          </ol>
        ) : (
          <InstallButton startOpen />                             // דפדפן רגיל: כפתור / הסבר פתוח
        )}
      </main>
    </>
  );
}
