// תמלול בענן: הסטודיו של יודי שולח לג'מיני ישירות עם קוד אישי. כאן נותנים לו דרך דרך השרת שלנו (פונקציה transcribe, המפתח של יודי בשרת),
// כך שאף אחת לא צריכה קוד, וזה עובד בכל טלפון. אם בשרת עוד אין מפתח – לא משנים כלום.
import { supabase } from '../lib/supabase';                                // החיבור והכניסה של האפליקציה

declare global {
  interface Window { __cloudTr?: (audioB64: string, signal?: AbortSignal) => Promise<unknown> }  // מה שהסטודיו קורא
}

async function run(audio: string, signal?: AbortSignal): Promise<unknown> {  // קטע אחד → התשובה של ג'מיני
  if (signal?.aborted) throw new Error('cancel');
  const { data, error } = await supabase.functions.invoke('transcribe', { body: { action: 'run', audio } }); // לשרת
  if (signal?.aborted) throw new Error('cancel');                              // בוטל בזמן ההמתנה
  if (error) {                                                                 // שגיאה → הודעה שהסטודיו מבין (מכסה וכו')
    let msg = error.message; try { msg = ((await (error as { context?: Response }).context?.json()) as { error?: string })?.error ?? msg; } catch { /* בלי פירוט */ }
    throw new Error(msg);
  }
  return data;
}

export async function installCloudTr() {                                       // אחרי שנפתח הסטודיו: יש מפתח בשרת?
  try {
    const { data } = await supabase.functions.invoke('transcribe', { body: { action: 'ping' } }); // בלי לפנות לגוגל
    if (!(data as { ready?: boolean })?.ready) return;                         // אין מפתח → נשאר כמו שהיה
    window.__cloudTr = run;                                                    // הסטודיו ישתמש בזה
    window.dispatchEvent(new Event('cloudtr'));                                // ומעדכן את המסך
  } catch { /* אין רשת / אין פונקציה → כמו שהיה */ }
}
