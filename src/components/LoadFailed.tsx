// "לא הצלחנו לטעון": הודעה אחת ברורה לכל מסכי הצוות, עם כפתור "לנסות שוב" – כדי שאף מסך לא ייתקע על "טוען…" או יציג "אין כלום" בטעות.
import { Component, type ReactNode } from 'react';                         // כלים של React
import { useLocation } from 'react-router-dom';                            // באיזה מסך אנחנו

export function LoadFailed({ what = 'את הרשימה', text, onRetry }: { what?: string; text?: string; onRetry: () => void }) { // ההודעה + כפתור (text = נוסח אחר במקום ברירת המחדל)
  const tip = 'בודקים שיש אינטרנט ומנסים שוב'; // מה עושים עכשיו
  return (
    <div className="load-failed" role="alert">                             {/* מודגש, כדי שלא יתבלבל עם "אין כלום" */}
      <p className="err">{text ?? `לא הצלחנו לטעון ${what}. ${tip}.`}</p>  {/* מה קרה ומה עושים */}
      <button className="btn ghost" onClick={onRetry}>לנסות שוב</button>  {/* טוען מחדש */}
    </div>
  );
}

// כשמסך לא הצליח להיטען בכלל (למשל אין קליטה, או שהאפליקציה התעדכנה באמצע) – במקום מסך ריק, הודעה עם רענון.
class Boundary extends Component<{ at: string; children: ReactNode }, { broken: boolean; at: string }> {
  state = { broken: false, at: this.props.at };                            // הכול תקין בהתחלה; זוכרים באיזה מסך
  static getDerivedStateFromError() { return { broken: true }; }           // משהו נשבר בטעינת המסך
  static getDerivedStateFromProps(p: { at: string }, s: { at: string }) {  // לפני כל ציור:
    return p.at !== s.at ? { broken: false, at: p.at } : null;             // עברו למסך אחר → מציגים אותו (לא נשארים תקועים על ההודעה)
  }
  render() {
    if (!this.state.broken) return this.props.children;                    // תקין → מציגים כרגיל
    return <main className="page"><LoadFailed what="את המסך" onRetry={() => location.reload()} /></main>; // נשבר → רענון של האפליקציה
  }
}

export function RootBoundary({ children }: { children: ReactNode }) {       // רשת ביטחון אחרונה סביב כל האפליקציה
  return <Boundary at="">{children}</Boundary>;                          // תקלה לא צפויה → הודעה עם כפתור, לעולם לא מסך לבן
}

export function LoadBoundary({ children }: { children: ReactNode }) {       // העטיפה שהאפליקציה משתמשת בה
  const { pathname } = useLocation();                                      // באיזה מסך אנחנו
  return <Boundary at={pathname}>{children}</Boundary>;                    // מסך אחר = התחלה נקייה
}
