// העלאת קבצים לגוגל דרייב מתוך האפליקציה. הקוד הועבר מאפליקציית הספרייה של יודי (אותו חיבור, אותו מפתח Google).
// הקבצים הגדולים (סרטונים) נשארים בדרייב; במסד נשמר רק "הקישור" אליהם.

export const CLIENT_ID = '927937584842-r10vtf6s84u2lmfrt78j24dc3elvqn4l.apps.googleusercontent.com'; // החיבור הקיים של יודי ל-Google (ציבורי, לא סוד)
const SCOPE = 'https://www.googleapis.com/auth/drive';                     // הרשאה לדרייב (כמו בספרייה הקיימת)

export type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void };
declare global { interface Window { google?: { accounts: { oauth2: { initTokenClient: (c: object) => TokenClient } } } } } // תיאור הספרייה של Google

let token: { value: string; until: number } | null = null;                 // "כרטיס כניסה" לדרייב (בזיכרון בלבד)
let client: TokenClient | null = null;                                     // מנהל ההתחברות של Google

export function loadGis(): Promise<void> {                                        // טוען את ספריית ההתחברות של Google (פעם אחת)
  if (window.google?.accounts) return Promise.resolve();                   // כבר טעון
  return new Promise((ok, fail) => {
    const s = document.createElement('script');                            // מוסיפים את הסקריפט לדף
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => fail(new Error('אין חיבור ל-Google כרגע'));
    document.head.appendChild(s);
  });
}

export function prepareDrive() {                                           // טוענים את Google מראש כשנכנסים למסכי הניהול –
  loadGis().catch(() => {});                                               // כדי שהחלון ייפתח מיד בלחיצה (טלפונים חוסמים חלון שנפתח באיחור)
}

export function driveToken(): Promise<string> {                            // מבקש מ-Google אישור לדרייב (חלון קופץ בפעם הראשונה)
  if (token && token.until > Date.now() + 60_000) return Promise.resolve(token.value); // יש כרטיס בתוקף → משתמשים בו
  if (window.google?.accounts) return askGoogle();                         // Google כבר טעון → החלון נפתח עוד בתוך הלחיצה
  return loadGis().then(askGoogle);                                        // אחרת: טוענים קודם (ייתכן שהחלון ייחסם – אז לוחצים שוב)
}

function askGoogle(): Promise<string> {                                    // פותח את חלון Google ומחכה לתשובה
  return new Promise((ok, fail) => {
    client = window.google!.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, callback: () => {}, // חלון Google
      error_callback: (e: { type?: string }) => fail(new Error(e?.type === 'popup_closed' ? 'חלון Google נסגר. נסו שוב' : 'Google חסם את החלון. לוחצים שוב על הכפתור')) }); // נסגר/נחסם → לא נתקעים
    client.callback = (r) => {                                             // מה עושים כש-Google עונה
      if (!r.access_token) return fail(new Error('לא התקבל אישור מ-Google'));
      token = { value: r.access_token, until: Date.now() + (r.expires_in ?? 3000) * 1000 }; // שומרים עד שפג
      ok(r.access_token);
    };
    client.requestAccessToken({ prompt: token ? '' : 'select_account' });  // פותח את חלון Google
  });
}

export async function moveToFolder(fileId: string, folderId: string): Promise<string[]> { // מעביר קובץ לתיקייה; מחזיר איפה היה (כדי שאפשר להחזיר)
  const t = await driveToken();                                            // כרטיס כניסה
  const api = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const h = { Authorization: 'Bearer ' + t };
  const cur = await fetch(`${api}?fields=parents&supportsAllDrives=true`, { headers: h }); // איפה הוא עכשיו
  if (cur.status === 401) { token = null; return moveToFolder(fileId, folderId); } // כרטיס פג → שוב
  if (!cur.ok) throw new Error(cur.status === 404 ? 'הקובץ לא נמצא בדרייב (אולי נמחק, או שאין לך גישה אליו)' : 'הדרייב לא ענה (' + cur.status + ')');
  const parents: string[] = (await cur.json()).parents ?? [];
  if (parents.length === 1 && parents[0] === folderId) return parents;     // כבר במקום – אין מה לעשות
  const res = await fetch(`${api}?addParents=${folderId}&removeParents=${parents.filter((p) => p !== folderId).join(',')}&supportsAllDrives=true&fields=id`,
    { method: 'PATCH', headers: h });                                      // מעבירים: מוסיפים תיקייה חדשה, מורידים את הישנה
  if (!res.ok) throw new Error(res.status === 403 ? 'אין לך הרשאה להזיז את הקובץ הזה בדרייב' : 'ההעברה בדרייב נכשלה (' + res.status + ')');
  return parents;                                                          // התיקייה הקודמת
}

export async function trashFile(fileId: string): Promise<void> {           // לפח של הדרייב (אפשר לשחזר משם 30 יום)
  const t = await driveToken();
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  if (!res.ok) throw new Error('לא הצלחנו להעביר לפח (' + res.status + ')');
}

export async function downloadFromDrive(fileId: string, onProgress?: (p: number) => void): Promise<Blob> { // הורדת קובץ מהדרייב (לשיתוף לסטטוס)
  const t = await driveToken();                                            // כרטיס כניסה
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: 'Bearer ' + t } });                        // מבקשים את הקובץ עצמו
  if (res.status === 401) { token = null; return downloadFromDrive(fileId, onProgress); } // כרטיס פג → שוב
  if (!res.ok || !res.body) throw new Error('לא הצלחנו להוריד מהדרייב (' + res.status + ')');
  const total = Number(res.headers.get('Content-Length')) || 0;            // גודל (אם ידוע) – בשביל אחוזים
  const reader = res.body.getReader(); const parts: BlobPart[] = []; let got = 0; // קוראים בחתיכות
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;                                // עוד חתיכה
    if (total) onProgress?.(got / total);                                  // מעדכנים אחוזים
  }
  return new Blob(parts, { type: res.headers.get('Content-Type') ?? 'application/octet-stream' }); // הקובץ השלם
}

export async function uploadToDrive(                                       // העלאת קובץ לתיקייה בדרייב, עם אחוזי התקדמות
  file: Blob, name: string, folderId: string, onProgress?: (p: number) => void,
): Promise<{ id: string; mimeType: string; size: number }> {
  const t = await driveToken();                                            // כרטיס כניסה
  const type = file.type || 'application/octet-stream';                    // סוג הקובץ
  const init = await fetch(                                                // שלב 1: "אני עומד להעלות קובץ כזה"
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,mimeType,size',
    { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(file.size) },
      body: JSON.stringify({ name, parents: [folderId] }) });              // שם + לאיזו תיקייה
  if (init.status === 401) { token = null; return uploadToDrive(file, name, folderId, onProgress); } // כרטיס פג → שוב
  if (!init.ok) throw new Error('הדרייב לא אישר את ההעלאה (' + init.status + ')');
  const loc = init.headers.get('Location')!;                               // הכתובת שאליה שולחים את הקובץ עצמו
  return new Promise((ok, fail) => {                                       // שלב 2: שולחים את הקובץ (עם התקדמות)
    const x = new XMLHttpRequest();
    x.open('PUT', loc); x.setRequestHeader('Content-Type', type);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); }; // אחוזים
    x.onload = () => (x.status < 300 ? ok(JSON.parse(x.responseText)) : fail(new Error('ההעלאה נכשלה (' + x.status + ')')));
    x.onerror = () => fail(new Error('הרשת נפלה באמצע. נסו שוב'));
    x.send(file);
  });
}
