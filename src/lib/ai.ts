// ה-AI שמסדר תוכן לתבנית (פונקציית השרת ai-format, עם המפתח של יודי). רק צוות.
import { supabase } from './supabase';                                     // החיבור למסד
import type { Recipe } from './cards';

async function small(file: File, max = 1600): Promise<{ mime: string; data: string }> { // תמונה מוקטנת ל-JPG (מהר וזול יותר לשלוח)
  const bmp = await createImageBitmap(file);                               // פתיחת התמונה
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.85);                             // data:image/jpeg;base64,...
  return { mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
}

async function ask<T>(action: 'recipe' | 'compliment', text: string, files: File[]): Promise<T> {
  const images = await Promise.all(files.slice(0, 6).map((f) => small(f))); // עד 6 תמונות
  const { data, error } = await supabase.functions.invoke('ai-format', { body: { action, text, images } });
  if (error || !data?.data) {
    const msg = (data as { error?: string } | null)?.error ?? '';
    throw new Error(/429|quota|RESOURCE/i.test(msg) ? 'ה-AI עמוס כרגע. מנסים שוב בעוד דקה' : 'ה-AI לא הצליח לסדר. בודקים שיש אינטרנט ומנסים שוב');
  }
  return data.data as T;
}

export async function aiRecipe(text: string, files: File[]): Promise<Recipe> { // מתכון → שדות התבנית
  const r = await ask<Partial<Recipe>>('recipe', text, files);
  return { title: (r.title ?? '').trim(), subtitle: r.subtitle?.trim() ?? '', ingredients: (r.ingredients ?? []).map((x) => x.trim()).filter(Boolean),
    steps: (r.steps ?? []).map((x) => x.trim()).filter(Boolean), tip: r.tip?.trim() ?? '', meta: r.meta?.trim() ?? '' };
}

export type Box = [number, number, number, number];                       // [ymin, xmin, ymax, xmax] בסקלה 0–1000
export async function aiCompliments(files: File[]): Promise<{ messages: string[]; crops: (Box | null)[] }> { // צילומי וואטסאפ → טקסט ההודעות + חיתוך לכל צילום
  const r = await ask<{ messages?: string[]; crops?: { image: number; box: number[] }[] }>('compliment', '', files);
  const crops = files.map((_, i) => { const b = r.crops?.find((c) => c.image === i)?.box; return b && b.length === 4 && b[2] > b[0] && b[3] > b[1] ? (b.map((n) => Math.max(0, Math.min(1000, n))) as Box) : null; }); // חיתוך תקין בלבד
  return { messages: (r.messages ?? []).map((x) => x.trim()).filter(Boolean), crops };
}
