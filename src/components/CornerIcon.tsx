// אייקון של פינה. בפינות של נחמית (היא, הטיפים והמתכונים שלה) – התמונה שלה במקום אימוג'י.
import type { Corner } from '../lib/types';

const HERS = ['נחמית', 'טיפים לבית', 'טיפים של נחמי', 'מתכונים של נחמית']; // השם הישן והחדש של פינת הטיפים
export function CornerIcon({ c }: { c: Corner }) {
  if (HERS.includes(c.title)) return <img className="ico face" src={`${import.meta.env.BASE_URL}nechamit-face.jpg`} alt="" width={46} height={46} loading="lazy" />;
  return <span className="ico" aria-hidden>{c.icon ?? ''}</span>;
}
