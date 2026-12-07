// מסך "פרסום בקהילה": כל הטפסים לקהל במסך אחד, מחולקים לשלוש קבוצות (עסקים / יד 2 / חסד).
import { Link } from 'react-router-dom';                       // מעבר לטופס
import { TopBar } from '../components/TopBar';                 // הפס העליון
import { GROUPS } from '../lib/forms';                         // רשימת הטפסים

export default function Advertise() {
  return (
    <>
      <TopBar title="פרסום בקהילה" />
      <main className="page">
        <p className="lead">מה תרצו לפרסם?</p>                                   {/* פתיח */}
        {GROUPS.map((g) => (                                                    // לכל קבוצה:
          <section key={g.title}>
            <h2 className="section-title">{g.title}</h2>                        {/* שם הקבוצה */}
            <div className="choices">
              {g.items.map((it) => (                                            // כפתור גדול לכל טופס
                <Link key={it.kind} to={`/publish/${it.kind}`} className="choice">
                  <b>{it.label}</b>                                             {/* שם הטופס */}
                  <span>{it.hint}</span>                                        {/* הסבר קצר */}
                </Link>
              ))}
            </div>
          </section>
        ))}
        <p className="note small">מענה יינתן תוך 24 שעות בימי עבודה. למקרים דחופים: <a href="tel:0504120123">050-4120123</a></p> {/* כמו באפליקציה הקיימת */}
      </main>
    </>
  );
}
