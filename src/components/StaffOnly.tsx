// שומר על מסכי הצוות: מי שלא מחובר מועבר לכניסה; עורך לא נכנס למסכים של נחמי בלבד.
import type { ReactNode } from 'react';                                    // תיאור "תוכן"
import { Navigate } from 'react-router-dom';                               // העברה למסך אחר
import { useAuth } from '../lib/auth';                                     // מי מחובר

export function StaffOnly({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  const { ready, role } = useAuth();                                       // מצב החיבור
  if (!ready) return <p className="note">טוען…</p>;                         // עוד בודקים
  if (!role) return <Navigate to="/login" replace />;                       // לא מהצוות → כניסה
  if (admin && role !== 'admin') return <Navigate to="/" replace />;        // מסך של נחמי בלבד
  return <>{children}</>;                                                   // מותר → מציגים
}
