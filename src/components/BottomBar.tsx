// הסרגל התחתון: קיצורים קבועים בתחתית כל מסך. כל אחד רואה את שלו – קהל, נחמי או עורך.
import { NavLink, useLocation } from 'react-router-dom';              // קישור שיודע אם הוא המסך הנוכחי
import { useAuth } from '../lib/auth';                                 // מי מחובר

const HIDE = ['/go', '/login'];                                        // מסכים בלי סרגל (מעבר לוואטסאפ, כניסה)

export function BottomBar() {
  const { role, asPublic } = useAuth();                                // נחמי / עורך / קהל
  const { pathname } = useLocation();                                  // איפה אנחנו
  if (HIDE.includes(pathname)) return null;                            // לא בכל מסך
  const staff = !!role && !asPublic;                                   // מסך צוות?
  const links: [string, string][] = staff && role === 'admin'          // נחמי
    ? [['/', 'דף הבית'], ['/admin/today', 'היום שלי'], ['/admin/review', 'מחכה לאישור'], ['/liked', 'השמורים שלי']]
    : staff                                                            // עורך
    ? [['/', 'דף הבית'], ['/admin/upload', 'להעלות'], ['/admin/library', 'מה שלחתי'], ['/liked', 'השמורים שלי']]
    : [['/', 'דף הבית'], ['/new', 'חדש'], ['/liked', 'השמורים שלי']]; // קהל
  return (
    <nav className="bottom-bar" aria-label="קיצורים">
      {links.map(([to, label]) => (
        <NavLink key={to} to={to} end className={({ isActive }) => 'bb-item' + (isActive ? ' on' : '')}>{label}</NavLink> // המסך הנוכחי מודגש
      ))}
    </nav>
  );
}
