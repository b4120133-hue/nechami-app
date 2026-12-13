// כמה נשאר לשלם על הזמנה: אותו חישוב בדיוק כמו במסך הלקוחות (crm/index.html) – כדי שהמספרים יהיו זהים.
// מחליפים נוסחה שם? מחליפים גם כאן.

export interface Order { customerId?: string; amount?: unknown; channel?: string; vatIncl?: boolean; type?: string; count?: unknown; priceMode?: string; // הזמנה, כמו שהיא שמורה
  start?: string; orderDate?: string; end?: string; payments?: { amount?: unknown }[]; barter?: { on?: boolean; mode?: string; value?: unknown; start?: string } }
const n = (v: unknown) => Number(v) || 0;                         // ריק = 0
const r2 = (v: number) => Math.round(v * 100) / 100;              // עד אגורות
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function addMonths(day: string, k: number): string {              // אותו יום בעוד k חודשים (31 → סוף החודש)
  const [y, m, dd] = day.split('-').map(Number), t = new Date(y, m - 1 + k, 1);
  t.setDate(Math.min(dd, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return ymd(t);
}
function months(start: string | undefined, end: string | undefined, today: string): number { // כמה חיובים חודשיים עד היום
  if (!start) return 0;
  const lim = end && end < today ? end : today;
  let k = 0; while (k < 1200 && addMonths(start, k) <= lim) k++;
  return k;
}
export function balance(o: Order, today = ymd(new Date())): number { // כמה נשאר לשלם על הזמנה אחת
  const monthly = o.type === 'monthly', start = o.start || o.orderDate || today;
  const base = o.type === 'series' && o.priceMode === 'per' ? n(o.amount) * Math.max(1, parseInt(String(o.count)) || 1) : n(o.amount); // סדרה במחיר ליחידה
  const one = o.channel === 'murshe' && !o.vatIncl ? r2(base + r2(base * 0.18)) : base; // עוסק מורשה: + מע"מ
  let due = r2(one * (monthly ? months(start, o.end, today) : 1));
  if (o.barter?.on) {                                             // ברטר: הכול → אין חוב; חלק → מורידים את שווי הברטר
    if (o.barter.mode === 'all') due = 0;
    else if (o.barter.mode === 'part') due = Math.max(0, r2(due - r2(n(o.barter.value) * (monthly ? months(o.barter.start || start, o.end, today) : 1))));
  }
  return Math.max(0, r2(due - (o.payments ?? []).reduce((t, p) => t + n(p.amount), 0)));
}
