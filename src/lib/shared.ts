// מה כבר שותף לסטטוס היום – נשמר בטלפון בלבד (רק סימון לנוחות; וואטסאפ לא מספר לנו אם באמת עלה).
import { ilLocal } from './schedule';
const KEY = 'sharedToday';
const today = () => ilLocal(new Date()).slice(0, 10);
export function sharedToday(): string[] { try { const s = JSON.parse(localStorage.getItem(KEY) ?? ''); return s.day === today() && Array.isArray(s.ids) ? s.ids : []; } catch { return []; } } // יום חדש → מתחילים מחדש
export function markShared(id: string) { try { localStorage.setItem(KEY, JSON.stringify({ day: today(), ids: [...new Set([...sharedToday(), id])] })); } catch { /* אין מקום – לא קריטי */ } }
export function tehillimSent(): boolean { try { return (JSON.parse(localStorage.getItem('dailyTasks') ?? '[]') as { kind?: string; sent?: string }[]).some((t) => t.kind === 'chapter' && t.sent === today()); } catch { return false; } } // הסטודיו רושם את זה אצלו
