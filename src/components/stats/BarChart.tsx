// גרף עמודות פשוט ב-SVG (בלי ספריות). מימין לשמאל: העמודה הראשונה בצד ימין.
// כל עמודה מקבלת צבע משלה (מחלקת CSS), כיתוב מתחת, ומספר מעליה כשביקשו.

export interface Bar {                                                     // עמודה אחת
  key: string;                                                             // מזהה ייחודי
  value: number;                                                           // הגובה (מספר)
  tone: string;                                                            // מחלקת הצבע
  label?: string;                                                          // כיתוב מתחת (או כלום)
  title: string;                                                           // מה מופיע בריחוף / לקורא מסך
  showValue?: boolean;                                                     // לכתוב את המספר מעל העמודה?
  strong?: boolean;                                                        // להבליט (למשל היום)
  inner?: number;                                                          // סדרה שנייה: עמודה צרה בתוך העמודה (למשל הורדות)
}

const W = 340, TOP = 18, BOTTOM = 20, LEFT = 24, RIGHT = 2;                // מידות הציור (מתכווץ לרוחב המסך)

function niceMax(m: number): number {                                      // מעגל את המקסימום למספר "יפה" לקווי העזר
  if (m <= 1) return 1;                                                    // אין כמעט נתונים
  const p = 10 ** Math.floor(Math.log10(m));                               // סדר הגודל
  for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= m) return f * p;        // הקטן שמכסה
  return 10 * p;                                                           // ליתר ביטחון
}

export function BarChart({ bars, label, height = 180 }: { bars: Bar[]; label: string; height?: number }) {
  const max = niceMax(Math.max(0, ...bars.map((b) => Math.max(b.value, b.inner ?? 0)))); // גובה הסקאלה (גם לסדרה השנייה)
  const plot = height - TOP - BOTTOM;                                      // גובה אזור העמודות
  const step = (W - LEFT - RIGHT) / Math.max(1, bars.length);              // רוחב לכל עמודה
  const bw = Math.max(3, step * 0.72);                                     // העמודה עצמה (עם רווח קטן)
  const y = (v: number) => TOP + plot - (v / max) * plot;                  // מספר → גובה בציור
  const half = max / 2;                                                    // קו עזר באמצע
  const fmt = (n: number) => (Number.isInteger(n) ? n : n.toFixed(1)).toLocaleString('he-IL'); // 1,234
  return (
    <svg className="st-chart" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
      {[max, half].map((g) => (                                            // שני קווי עזר עם מספר
        <g key={g} className="st-grid" aria-hidden="true">
          <line x1={LEFT} x2={W - RIGHT} y1={y(g)} y2={y(g)} />
          <text x={0} y={y(g) + 4}>{fmt(g)}</text>
        </g>
      ))}
      <line className="st-base" x1={LEFT} x2={W - RIGHT} y1={TOP + plot} y2={TOP + plot} aria-hidden="true" /> {/* קו הבסיס */}
      {bars.map((b, i) => {                                                // עמודה לכל נתון
        const x = W - RIGHT - (i + 1) * step + (step - bw) / 2;            // מימין לשמאל
        const h = Math.max(b.value ? 2 : 1.5, (b.value / max) * plot);     // גם אפס נראה כפס דק
        return (
          <g key={b.key} className={b.tone + (b.strong ? ' st-strong' : '') + (b.value ? '' : ' st-zero')}>
            <rect x={x} y={TOP + plot - h} width={bw} height={h} rx={2}><title>{b.title}</title></rect>
            {!!b.inner && (                                                // הסדרה השנייה: פס זהב צר מלמטה
              <rect className="st-inner" x={x + bw * 0.3} y={y(b.inner)} width={bw * 0.4} height={TOP + plot - y(b.inner)} rx={1}><title>{b.title}</title></rect>)}
            {b.showValue && b.value > 0 && (                               // המספר מעל העמודה
              <text className="st-val" x={x + bw / 2} y={TOP + plot - h - 4}>{b.value.toLocaleString('he-IL')}</text>)}
            {b.label && <text className="st-x" x={x + bw / 2} y={height - 5}>{b.label}</text>} {/* כיתוב מתחת */}
          </g>
        );
      })}
    </svg>
  );
}

export function Legend({ items }: { items: [tone: string, text: string][] }) { // מקרא צבעים קטן
  return (
    <ul className="st-legend" aria-hidden="true">                          {/* הצבעים מוסברים גם במילים בסיכום */}
      {items.map(([tone, text]) => <li key={tone}><i className={tone} />{text}</li>)}
    </ul>
  );
}
