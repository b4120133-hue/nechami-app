// מי חייבת כסף: מחבר לכל לקוחה את מה שנשאר לשלם על ההזמנות שלה.
import { balance, type Order } from './balance';                 // החישוב עצמו
import { supabase } from './supabase';                            // המסד (נותן רק למורשים)

export interface Debt { id: string; name: string; phone: string; sum: number } // לקוחה שחייבת
export async function debts(): Promise<{ any: boolean; list: Debt[] }> {                  // כל מי שנשאר לה לשלם, מהגבוה לנמוך
  const all = async (col: string) => {                            // המסד נותן עד 1000 בכל פעם
    const out: { id: string; doc: Record<string, unknown> }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('crm_docs').select('id,doc').eq('col', col).order('id').range(from, from + 999);
      if (error) throw error;
      out.push(...((data ?? []) as typeof out));
      if ((data?.length ?? 0) < 1000) return out;
    }
  };
  const [cs, os] = await Promise.all([all('customers'), all('orders')]);
  const sum = new Map<string, number>();                          // לקוחה → סך החוב
  for (const { doc } of os) { const o = doc as Order; if (o.customerId) sum.set(o.customerId, Math.round(((sum.get(o.customerId) ?? 0) + balance(o)) * 100) / 100); }
  return { any: cs.length > 0, list: cs.map(({ id, doc }) => ({ id, name: String(doc.name ?? 'בלי שם'), phone: String(doc.phone ?? ''), sum: sum.get(String(doc.id ?? id)) ?? sum.get(id) ?? 0 }))
    .filter((d) => d.sum > 0).sort((a, b) => b.sum - a.sum) };
}
