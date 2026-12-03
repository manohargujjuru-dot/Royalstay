// Search box with suggestions from the real data, starting at the first letter typed.
import { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import '../styles/suggest.css';

const MAX = 7;

/** Matches at the start of the text first, then at the start of any word, then anywhere. */
function match(items, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const seen = new Set();
  const found = [];
  items.forEach((it) => {
    const text = String(it.text || '').trim();
    const low = text.toLowerCase();
    const at = low.indexOf(q);
    if (at < 0 || low === q || seen.has(low)) return;
    seen.add(low);
    const word = low.split(/[\s@.\-_]+/).some((w) => w.startsWith(q));
    found.push({ ...it, text, rank: at === 0 ? 0 : word ? 1 : 2 });
  });
  return found.sort((a, b) => a.rank - b.rank || a.text.localeCompare(b.text)).slice(0, MAX);
}

function Marked({ text, query }) {
  const at = text.toLowerCase().indexOf(query.trim().toLowerCase());
  const end = at + query.trim().length;
  return <span className="sg-text">{text.slice(0, at)}<mark>{text.slice(at, end)}</mark>{text.slice(end)}</span>;
}

/** Suggestions for booking searches: ID, guest name, mobile (and email when the page searches it). */
export const bookingSuggestions = (bookings, { email = false } = {}) => bookings.flatMap((b) => [
  { text: b.id, hint: b.guest.name, id: b.id },
  { text: b.guest.name, hint: 'Guest', id: b.id },
  { text: b.guest.phone, hint: `Mobile · ${b.guest.name}`, id: b.id },
  ...(email ? [{ text: b.guest.email, hint: `Email · ${b.guest.name}`, id: b.id }] : []),
]);

export default function SuggestInput({ value, onChange, onPick, items, placeholder, className = '', style }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const listId = useId();
  const found = useMemo(() => (open ? match(items, value) : []), [open, items, value]);
  const pick = (it) => { setOpen(false); onChange(it.text); onPick?.(it); };
  const keys = (e) => {
    if (e.key === 'Escape') setOpen(false);
    if (!found.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((at + 1) % found.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt(at <= 0 ? found.length - 1 : at - 1); }
    if (e.key === 'Enter' && found[at]) { e.preventDefault(); pick(found[at]); }
  };
  return (
    <div className={`input-icon suggest ${className}`} style={style}>
      <Search size={16} />
      <input className="input" placeholder={placeholder} value={value} autoComplete="off" role="combobox" aria-expanded={found.length > 0} aria-controls={listId}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAt(-1); }} onKeyDown={keys} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} />
      {found.length > 0 && (
        <ul className="sg-list" id={listId} role="listbox">
          {found.map((it, i) => (
            // mousedown is held back so the box keeps focus until the click lands
            <li key={it.text} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => pick(it)}>
              <Marked text={it.text} query={value} />
              {it.hint && <small>{it.hint}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
