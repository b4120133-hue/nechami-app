// "לא הצלחנו לטעון": הודעה אחת ברורה לכל מסכי הצוות, עם כפתור "לנסות שוב" – כדי שאף מסך לא ייתקע על "טוען…" או יציג "אין כלום" בטעות.
import { Component, type ReactNode } from 'react';                         // כלים של React
import { useAuth } from '../lib/auth';                                     // נחמי (נקבה) או עורכים (רבים)

export function LoadFailed({ what = 'את הרשימה', text, onRetry }: { what?: string; text?: string; onRetry: () => void }) { // ההודעה + כפתור (text = נוסח אחר במקום ברירת המחדל)
  const { role } = useAuth();                                              // מי קורא
  const tip = role === 'admin' ? 'בדקי שיש אינטרנט ונסי שוב' : 'בדקו שיש אינטרנט ונסו שוב'; // מה עושים עכשיו
  return (
    <div className="load-failed" role="alert">                             {/* מודגש, כדי שלא יתבלבל עם "אין כלום" */}
      <p className="err">{text ?? `לא הצלחנו לטעון ${what}. ${tip}.`}</p>  {/* מה קרה ומה עושים */}
      <button className="btn ghost" onClick={onRetry}>🔄 לנסות שוב</button>  {/* טוען מחדש */}
    </div>
  );
}

// כשמסך לא הצליח להיטען בכלל (למשל אין קליטה, או שהאפליקציה התעדכנה באמצע) – במקום מסך ריק, הודעה עם רענון.
export class LoadBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };                                               // הכול תקין בהתחלה
  static getDerivedStateFromError() { return { broken: true }; }           // משהו נשבר בטעינת המסך
  render() {
    if (!this.state.broken) return this.props.children;                    // תקין → מציגים כרגיל
    return <main className="page"><LoadFailed what="את המסך" onRetry={() => location.reload()} /></main>; // נשבר → רענון של האפליקציה
  }
}
