// צוות: מביא מראש את קוד המסכים ואת הנתונים שלהם, כך שכל כפתור בתפריט נפתח בלי "טוען…".
import { IN_LIBRARY, listItems, listRequests } from './admin';                // הנתונים
import { fresh, recall } from './memory';                         // איפה שומרים

export async function warm(role: 'admin' | 'editor') {
  const code: Promise<unknown>[] = [import('../pages/admin/Library'), import('../pages/admin/Upload'), import('../pages/admin/Team')]; // מסכים של כל הצוות
  if (role === 'admin') code.push(import('../pages/admin/Today'), import('../components/ItemAdmin'), import('../pages/admin/Review'), import('../pages/admin/Requests'), import('../pages/admin/Stats'), import('../pages/admin/Weekly')); // ושל נחמי
  if (role !== 'admin') { await Promise.all(code); return; }    // עורך רואה רק את שלו – נטען במסך
  await Promise.all([...code,                                    // הקוד והנתונים במקביל (לא מחכים לקוד לפני הנתונים)
    recall('lib:0:') ?? fresh('lib:0:', () => listItems({ status: IN_LIBRARY })),       // הספרייה
    recall('review') ?? fresh('review', () => listItems({ status: ['pending_review'] })), // מחכה לאישור
    recall('req:new') ?? fresh('req:new', () => listRequests('new')), // בקשות חדשות
  ]);
}
