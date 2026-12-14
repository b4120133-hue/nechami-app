// בקשה מהקהל → טיוטת פרסום (שם, טקסט, פינה, תאריך סיום) או הערה ללקוח. נחמי רואה הכול לפני שמשהו עולה.
import { FORMS, ILS, KIND_LABEL, type RequestKind, type Values } from './forms'; // סוגי הטפסים והמחירים
import { ilLocal } from './schedule';                            // תאריך בשעון ישראל
import type { PublicRequest } from './types';

const CORNER: Partial<Record<RequestKind, string>> = {           // לאיזו פינה זה שייך (לפי שם הפינה)
  business_ad: 'פרסומים והמלצות', yad2_paid: 'מכירות יד 2', yad2_free: 'מכירות יד 2', shidduch: 'שידוכים', lost: 'השבת אבידה', found: 'השבת אבידה',
};
export interface Draft { file?: File; title?: string; body?: string; until?: string; corner?: string; cornerId?: string; requestId?: string } // מה שמסך ההעלאה מקבל מוכן
export const canPublish = (r: PublicRequest) => !!CORNER[r.kind as RequestKind]; // ערכות שבת והתנדבות – לא מתפרסמות
export const isPaid = (r: PublicRequest) => r.kind === 'business_ad' || r.kind === 'yad2_paid'; // בתשלום → יכול להיות לקוח

export function toDraft(r: PublicRequest, photo?: Blob): Draft {
  const text = String(r.data.text ?? r.data.extras ?? '').trim(), day = ilLocal(new Date()).slice(0, 10);
  const first = text.split(/[\n,.]/)[0].trim().slice(0, 50);      // תחילת הטקסט = שם
  const short = `${day.slice(8)}.${day.slice(5, 7)}`;             // "14.12" – שלא יהיו שני פריטים באותו שם
  const title = r.kind === 'shidduch' ? `שידוך ל${r.data.for ?? 'מועמד'} ${short}` : r.kind === 'business_ad' ? r.name
    : r.kind === 'lost' ? `אבד: ${first || short}` : r.kind === 'found' ? `נמצא: ${first || short}` : first || `יד 2 ${short}`;
  const tel = ['yad2_paid', 'yad2_free', 'lost', 'found'].includes(r.kind) && !text.replace(/\D/g, '').includes(r.phone) ? `לפרטים: ${r.phone}` : ''; // טלפון – אם לא כתבו אותו
  let until: string | undefined;                                  // פרסום לעסק: עד סוף החודשים שהוזמנו
  if (r.kind === 'business_ad') { const d = new Date(day + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + (Number(r.data.months) || 1)); until = d.toISOString().slice(0, 10); }
  return { requestId: r.id, title, until, corner: CORNER[r.kind as RequestKind],
    body: (r.kind === 'business_ad' ? [] : [text, tel]).filter(Boolean).join('\n') || undefined, // עסק: "תוספות" זו בקשה לנחמי, לא טקסט לקהל
    file: photo && new File([photo], 'תמונה.jpg', { type: photo.type.startsWith('image/') ? photo.type : 'image/jpeg' }) };
}

export function clientNote(r: PublicRequest): string {            // מה הזמין – נשמר בהערות של הלקוח
  const p = FORMS[r.kind as RequestKind].price?.(r.data as Values); // פירוט המחיר
  return [`הגיע מהאפליקציה ${ilLocal(r.created_at).slice(0, 10).split('-').reverse().join('.')} · ${KIND_LABEL[r.kind as RequestKind]}`,
    ...(p ? [...p.lines.map(([l, n]) => `${l}: ${ILS(n)}`), `סה״כ ${ILS(p.total)}`] : []), String(r.data.text ?? r.data.extras ?? '')].filter(Boolean).join('\n');
}
