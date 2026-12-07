// קישורים ששותפו מהאפליקציה הישנה (למשל ‎#t-1.1.1 = מתכונים) ממשיכים לעבוד: מעבירים לפינה החדשה.
import { Navigate, useParams } from 'react-router-dom';         // ניתוב
import { useCached } from '../lib/cache';                       // טעינה מהירה
import { getCorners } from '../lib/api';                        // הפינות

export default function LegacyCorner() {
  const { n = '' } = useParams();                               // המספר הישן (1, 2, 3…)
  const { data, loading } = useCached('corners', getCorners);   // הפינות
  const match = data?.find((c) => !c.parent_id && c.sort === Number(n)); // הפינה שהמספר שלה תואם
  if (match) return <Navigate to={`/c/${match.id}`} replace />; // נמצאה → אליה
  if (!loading) return <Navigate to="/" replace />;             // לא נמצאה → לבית
  return <p className="note">טוען…</p>;                         // עוד מחפש
}
