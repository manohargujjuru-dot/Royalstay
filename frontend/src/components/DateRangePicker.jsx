import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, CalendarCheck, Sparkles } from 'lucide-react';
import { useStore } from '../context/HotelStore';
import { addDays, nights, TODAY } from '../utils/helpers';

/**
 * Advanced date-range calendar for Check In / Check Out.
 * - two months side by side (one on phones), month navigation
 * - pick check-in, then check-out; hover previews the stay
 * - live availability per night (rooms left across all categories) + lowest nightly price
 * - quick presets, nights counter, weekend tint, today marker, past dates disabled
 */
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const parts = (s) => { const d = new Date(s + 'T00:00:00Z'); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: (d.getUTCDay() + 6) % 7 }; };
const label = (s, opts) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const shortPrice = (n) => (n >= 1000 ? `₹${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : `₹${n}`);

function monthDays(y, m) {
  const first = iso(y, m, 1);
  const lead = parts(first).wd;
  const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => iso(y, m, i + 1))];
}

export default function DateRangePicker({ checkIn, checkOut, focus = 'in', onChange, onClose }) {
  const { categories, availableCount } = useStore();
  const [picking, setPicking] = useState(focus); // which end the next click sets
  const [draft, setDraft] = useState({ in: checkIn, out: checkOut });
  const [hover, setHover] = useState(null);
  const start = parts(focus === 'out' ? checkOut : checkIn);
  const [view, setView] = useState({ y: start.y, m: start.m });
  const box = useRef(null);
  const minMonth = parts(TODAY);
  const [place, setPlace] = useState(null); // desktop position next to the search bar

  // Placed just above the search bar when it fits under the navbar, otherwise as high as the window allows.
  useLayoutEffect(() => {
    const position = () => {
      const bar = document.querySelector('.glass-search');
      if (!bar || !box.current || window.innerWidth <= 760) return setPlace(null);
      const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; // large screens are scaled
      const anchor = bar.getBoundingClientRect();
      const width = box.current.offsetWidth;
      const height = box.current.offsetHeight;
      const nav = document.querySelector('header.navbar')?.getBoundingClientRect().bottom || 0;
      const viewH = window.innerHeight / zoom;
      let top = anchor.top / zoom - height - 10;
      if (top < nav / zoom + 6) top = Math.max(6, Math.min(nav / zoom + 6, viewH - height - 6));
      const left = Math.max(8, Math.min((anchor.left + anchor.width / 2) / zoom - width / 2, window.innerWidth / zoom - width - 8));
      return setPlace({ top: top + window.scrollY / zoom, left });
    };
    position();
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, []);

  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose();
    const away = (e) => box.current && !box.current.contains(e.target) && !e.target.closest('.gcard-date') && onClose();
    document.addEventListener('keydown', key);
    document.addEventListener('mousedown', away);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', away); };
  }, [onClose]);

  const months = [view, { y: view.m === 11 ? view.y + 1 : view.y, m: (view.m + 1) % 12 }];
  const canPrev = view.y > minMonth.y || (view.y === minMonth.y && view.m > minMonth.m);
  const shift = (n) => setView(({ y, m }) => { const t = y * 12 + m + n; return { y: Math.floor(t / 12), m: t % 12 }; });

  // availability + lowest price for every visible night (memoised per visible months)
  const info = useMemo(() => {
    const map = {};
    const active = categories.filter((c) => c.status !== 'Inactive');
    months.forEach(({ y, m }) => monthDays(y, m).forEach((d) => {
      if (!d || d < TODAY) return;
      let left = 0, low = Infinity;
      active.forEach((c) => { const a = availableCount(c.id, d, addDays(d, 1)); left += a; if (a > 0) low = Math.min(low, c.rate); });
      map[d] = { left, low: low === Infinity ? null : low };
    }));
    return map;
  }, [view.y, view.m, categories, availableCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (d) => {
    if (picking === 'in' || d <= draft.in) {
      setDraft({ in: d, out: '' }); // new check-in → now choose check-out
      setPicking('out');
      return;
    }
    const next = { in: draft.in, out: d };
    setDraft(next);
    onChange(next);
    setTimeout(onClose, 220);
  };
  // A preset applies at once and stays open with the stay highlighted, so the guest sees what changed
  // ("Tonight" often equals the default dates, which made an instant close look like nothing happened).
  const preset = (ci, co) => {
    const next = { in: ci, out: co };
    setDraft(next);
    setPicking('in');
    setHover(null);
    const p = parts(ci);
    setView({ y: p.y, m: p.m });
    onChange(next);
  };
  const wd = parts(TODAY).wd; // 0 = Monday
  const fri = addDays(TODAY, (4 - wd + 7) % 7);
  const presets = [
    ['Tonight', TODAY, addDays(TODAY, 1)],
    ['This weekend', fri, addDays(fri, 2)],
    ['Next week', addDays(TODAY, 7 - wd), addDays(TODAY, 7 - wd + 3)],
    ['A week away', addDays(TODAY, 1), addDays(TODAY, 8)],
  ];

  const end = draft.out || (picking === 'out' && hover && hover > draft.in ? hover : null);
  const n = draft.out ? nights(draft.in, draft.out) : end ? nights(draft.in, end) : 0;

  const ui = (
    <div className="drp drp-compact" ref={box} role="dialog" aria-label="Choose your dates" style={place || undefined}>
      <div className="drp-head">
        <div className={`drp-tab ${picking === 'in' ? 'on' : ''}`} onClick={() => setPicking('in')}>
          <small>Check In</small><b>{label(draft.in, { weekday: 'short', day: '2-digit', month: 'short' })}</b>
        </div>
        <span className="drp-n">{n ? `${n} night${n > 1 ? 's' : ''}` : '—'}</span>
        <div className={`drp-tab ${picking === 'out' ? 'on' : ''}`} onClick={() => draft.out && setPicking('out')}>
          <small>Check Out</small><b>{end ? label(end, { weekday: 'short', day: '2-digit', month: 'short' }) : 'Select date'}</b>
        </div>
        <button type="button" className="drp-x" onClick={onClose} aria-label="Close calendar"><X size={18} /></button>
      </div>

      <div className="drp-presets">
        <Sparkles size={14} />
        {presets.map(([t, ci, co]) => {
          const on = draft.in === ci && draft.out === co;
          return <button type="button" key={t} className={on ? 'on' : undefined} aria-pressed={on} onClick={() => preset(ci, co)}>{t}</button>;
        })}
      </div>

      <div className="drp-months">
        <button type="button" className="drp-nav prev" disabled={!canPrev} onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
        <button type="button" className="drp-nav next" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={18} /></button>
        {months.map(({ y, m }, mi) => (
          <div key={`${y}-${m}`} className={`drp-month ${mi ? 'second' : ''}`}>
            <div className="drp-title">{label(iso(y, m, 1), { month: 'long', year: 'numeric' })}</div>
            <div className="drp-grid">
              {WEEK.map((w, i) => <span key={w} className={`drp-wk ${i > 4 ? 'we' : ''}`}>{w}</span>)}
              {monthDays(y, m).map((d, i) => {
                if (!d) return <span key={`e${i}`} />;
                const past = d < TODAY;
                const inf = info[d];
                const isStart = d === draft.in;
                const isEnd = end && d === end;
                const inRange = end && d > draft.in && d < end;
                const tone = !inf ? '' : inf.left === 0 ? 'sold' : inf.left <= 3 ? 'few' : 'ok';
                const weekend = [5, 6].includes(parts(d).wd);
                return (
                  <button type="button" key={d} disabled={past} onClick={() => pick(d)} onMouseEnter={() => setHover(d)}
                    className={['drp-day', past && 'past', isStart && 'start', isEnd && 'end', inRange && 'range', d === TODAY && 'today', weekend && 'we', tone].filter(Boolean).join(' ')}
                    title={inf ? (inf.left ? `${inf.left} room${inf.left > 1 ? 's' : ''} left · from ₹${inf.low?.toLocaleString('en-IN')}` : 'Sold out') : undefined}>
                    <span className="dn">{parts(d).d}</span>
                    {inf && !past && <span className="dp">{inf.left ? shortPrice(inf.low) : 'Full'}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="drp-foot">
        <div className="drp-legend">
          <span><i className="ok" /> Available</span><span><i className="few" /> Few left</span><span><i className="sold" /> Sold out</span>
        </div>
        <div className="row gap-8">
          <span className="small muted hide-sm">{picking === 'out' && !draft.out ? 'Now choose your check-out date' : 'Prices shown are the lowest nightly rate'}</span>
          <button type="button" className="btn btn-primary btn-sm" disabled={!draft.out} onClick={() => { onChange(draft); onClose(); }}><CalendarCheck size={15} /> Apply</button>
        </div>
      </div>
    </div>
  );
  // rendered at page level so the navbar and its buttons can never sit on top of it
  return createPortal(ui, document.body);
}
