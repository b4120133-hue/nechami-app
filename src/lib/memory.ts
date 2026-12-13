// זיכרון למסכי הצוות: מה שכבר נטען מוצג מיד בכניסה הבאה למסך, ובינתיים מגיעה גרסה טרייה.
// נשמר רק כל עוד האפליקציה פתוחה (לא נכתב לטלפון – יש כאן שמות וטלפונים מהבקשות), ונמחק ביציאה מהחשבון.
let mem = new Map<string, unknown>();                             // המגירה

export const recall = <T>(key: string) => mem.get(key) as T | undefined; // מה ששמור (או כלום)
export function keep<T>(key: string, value: T): T { mem.set(key, value); return value; } // שומר ומחזיר
export async function fresh<T>(key: string, load: () => Promise<T>): Promise<T> { // מביא טרי ושומר
  const mine = mem, v = await load();                             // לאיזו מגירה התחלנו
  if (mine === mem) mem.set(key, v);                              // יצאו מהחשבון בינתיים? לא שומרים
  return v;
}
export function drop(prefix: string) { for (const k of [...mem.keys()]) if (k.startsWith(prefix)) mem.delete(k); } // השתנה משהו → שוכחים
export function forgetAll() { mem = new Map(); }                  // יציאה / מישהו אחר נכנס
