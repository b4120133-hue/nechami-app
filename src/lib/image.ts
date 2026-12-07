// הקטנת תמונה בטלפון לפני העלאה: תמונה של 6MB מהמצלמה יורדת לכ-300KB, נשלחת מהר ונכנסת למגבלה.

export async function shrinkImage(file: File, maxSide = 1600, quality = 0.85): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('אפשר לצרף רק תמונה');  // הגנה: רק תמונות
  const bmp = await createImageBitmap(file);                                   // פותחים את התמונה בזיכרון
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));        // כמה להקטין (לא מגדילים)
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);  // המידות החדשות
  const canvas = document.createElement('canvas');                             // "דף ציור" בגודל החדש
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);                         // מציירים את התמונה מוקטנת
  bmp.close();                                                                 // משחררים זיכרון
  return await new Promise<Blob>((ok, fail) =>                                 // שומרים כ-JPEG
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error('לא הצלחנו לעבד את התמונה'))), 'image/jpeg', quality));
}
