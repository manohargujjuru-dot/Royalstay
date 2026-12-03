import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import RoomTour from './tour';
import { Link, useNavigate } from 'react-router-dom';
import { Users, BedDouble, Rotate3d, ChevronDown, Search, CalendarDays, UserRound, Minus, Plus } from 'lucide-react';
import { Img, Badge, Modal, LogoLoader, BackButton } from './ui';
import { useStore } from '../context/HotelStore';
import { useAuth } from '../context/AuthContext';
import DateRangePicker from './DateRangePicker';
import { inr, TODAY, addDays, guestLimits } from '../utils/helpers';

export const PageHero = ({ title, sub, image, crumb }) => (
  <section className="page-hero" style={{ backgroundImage: `url(${image})` }}>
    <div className="container">
      <BackButton fallback="/" className="on-hero" />
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
      <div className="crumbs"><Link to="/">Home</Link> &nbsp;/&nbsp; {crumb || title}</div>
    </div>
  </section>
);

export const SectionHead = ({ eyebrow, title, text }) => (
  <div className="section-head">
    <span className="eyebrow">{eyebrow}</span>
    <h2 className="section-title">{title}</h2>
    {text && <p className="muted">{text}</p>}
  </div>
);

export function SearchBox({ initial = {}, compact }) {
  const nav = useNavigate();
  const [f, setF] = useState({ in: initial.in || TODAY, out: initial.out || addDays(TODAY, 2), adults: initial.adults || 2, children: initial.children || 0 });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const { refresh, categories } = useStore();
  const max = guestLimits(categories);
  const { isStaff } = useAuth();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = (e) => {
    e.preventDefault();
    if (busy) return undefined;
    if (f.out <= f.in) return setErr('Check-out must be after check-in.');
    if (f.in < TODAY) return setErr('Check-in cannot be in the past.');
    setErr('');
    setBusy(true);
    // the loader closes once the latest bookings have arrived (at least 1.5 seconds), then the room cards refresh
    const latest = Promise.resolve(isStaff ? null : refresh(['blocks'])).catch(() => {});
    Promise.all([latest, new Promise((done) => setTimeout(done, 1500))]).then(() => {
      if (!alive.current) return;
      setBusy(false);
      nav(`/rooms?in=${f.in}&out=${f.out}&adults=${f.adults}&children=${f.children}`);
    });
    return undefined;
  };
  return (
    <form className="search-box" onSubmit={go} style={compact ? { boxShadow: 'var(--shadow)' } : undefined}>
      <div className="field"><label>Check-in</label><input type="date" className="input" min={TODAY} value={f.in} onChange={set('in')} /></div>
      <div className="field"><label>Check-out</label><input type="date" className="input" min={addDays(f.in, 1)} value={f.out} onChange={set('out')} /></div>
      <div className="field"><label>Adults</label><select className="select" value={f.adults} onChange={set('adults')}>{Array.from({ length: max.adults }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select></div>
      <div className="field"><label>Children</label><select className="select" value={f.children} onChange={set('children')}>{Array.from({ length: max.children + 1 }, (_, i) => i).map((n) => <option key={n}>{n}</option>)}</select></div>
      <button className="btn btn-primary btn-lg" disabled={busy}><Search size={17} /> Check Availability</button>
      {busy && <LogoLoader text="Checking availability…" />}
      {err && <div className="err" style={{ gridColumn: '1/-1' }}>{err}</div>}
    </form>
  );
}

/** Home-page booking bar — frosted "mirror" glass cards: big date display, nights badge, guests popover. */
function GlassDate({ label, value, active, onOpen }) {
  const d = new Date(value + 'T00:00:00');
  return (
    <div className={`gcard gcard-date ${active ? 'g-active' : ''}`} onClick={onOpen} role="button" tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen()} aria-label={`${label}: ${value}`} aria-haspopup="dialog">
      <span className="g-icon"><CalendarDays size={20} /></span>
      <span className="g-text">
        <span className="g-label">{label}</span>
        <span className="g-date">
          <b>{String(d.getDate()).padStart(2, '0')}</b>
          <span>{d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}<em>{d.toLocaleDateString('en-IN', { weekday: 'long' })}</em></span>
        </span>
      </span>
    </div>
  );
}

export function HeroSearch() {
  const nav = useNavigate();
  const max = guestLimits(useStore().categories);
  const [f, setF] = useState({ in: TODAY, out: addDays(TODAY, 1), adults: 2, children: 0 });
  const [open, setOpen] = useState(false);
  const [cal, setCal] = useState(null); // 'in' | 'out' | null — which date the calendar is choosing
  const pop = useRef(null);
  const guests = f.adults + f.children;
  const n = Math.max(1, Math.round((new Date(f.out) - new Date(f.in)) / 86400000));
  useEffect(() => {
    const away = (e) => pop.current && !pop.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);
  const go = (e) => { e.preventDefault(); nav(`/rooms?in=${f.in}&out=${f.out}&adults=${f.adults}&children=${f.children}`); };
  const counter = (k, label, sub, min, max) => (
    <div className="g-row">
      <span><b>{label}</b><small>{sub}</small></span>
      <span className="qty">
        <button type="button" onClick={() => setF({ ...f, [k]: Math.max(min, f[k] - 1) })} disabled={f[k] <= min}><Minus size={14} /></button>
        <span>{f[k]}</span>
        <button type="button" onClick={() => setF({ ...f, [k]: Math.min(max, f[k] + 1) })} disabled={f[k] >= max}><Plus size={14} /></button>
      </span>
    </div>
  );
  return (
    <form className="glass-search" onSubmit={go}>
      <GlassDate label="Check In" value={f.in} active={cal === 'in'} onOpen={() => { setOpen(false); setCal('in'); }} />
      <span className="g-nights" title={`${n} night${n > 1 ? 's' : ''}`}><b>{n}</b>{n > 1 ? 'Nights' : 'Night'}</span>
      <GlassDate label="Check Out" value={f.out} active={cal === 'out'} onOpen={() => { setOpen(false); setCal('out'); }} />
      <div className={`gcard ${open ? 'g-open' : ''}`} ref={pop} onClick={() => setOpen(true)} role="button" tabIndex={0} aria-expanded={open}>
        <span className="g-icon"><UserRound size={20} /></span>
        <span className="g-text">
          <span className="g-label">Guests</span>
          <span className="g-date">
            <b>{String(guests).padStart(2, '0')}</b>
            <span>Guest{guests > 1 ? 's' : ''}<em>{f.adults} Adult{f.adults > 1 ? 's' : ''}{f.children ? ` · ${f.children} Child${f.children > 1 ? 'ren' : ''}` : ''}</em></span>
          </span>
        </span>
        <ChevronDown size={18} className="g-chev" />
        {open && (
          <div className="g-pop" onClick={(e) => e.stopPropagation()}>
            {counter('adults', 'Adults', 'Age 12+', 1, max.adults)}
            {counter('children', 'Children', 'Below 12', 0, max.children)}
            <div className="xs muted mt-8">Up to {max.adults} adults + {max.children} children per room. Larger group? Book each room separately or call us.</div>
            <button type="button" className="btn btn-primary btn-sm w-full mt-8" onClick={() => setOpen(false)}>Done</button>
          </div>
        )}
      </div>
      <button className="btn btn-gold g-btn"><Search size={19} /> Search Rooms</button>
      {cal && (
        <DateRangePicker key={cal} checkIn={f.in} checkOut={f.out} focus={cal}
          onChange={(r) => setF((x) => ({ ...x, in: r.in, out: r.out }))} onClose={() => setCal(null)} />
      )}
    </form>
  );
}

/** Room card (reference design): photo · name · price/night · guests & bed · full-width Book Now. */
export function RoomCard({ cat, avail, query = '', reason }) {
  const soldOut = avail === 0;
  const [tour, setTour] = useState(false);
  return (
    <div className="card room-card rc">
      <div className="rc-media">
        <Link to={`/rooms/${cat.id}${query}`} className="room-img" aria-label={`${cat.name} details`}>
          <Img src={cat.images[0]} alt={cat.name} />
          {avail != null && <span className="tag">{soldOut ? <Badge tone="b-red">{reason || 'Sold out'}</Badge> : <Badge tone="b-green">{avail} left</Badge>}</span>}
        </Link>
        <button type="button" className="tag360" onClick={() => setTour(true)} aria-label={`Open 360° view of ${cat.name}`}><Rotate3d size={14} /> 360° View</button>
      </div>
      {/* rendered at page level: the card's hover effect would otherwise trap the pop-up inside it */}
      {tour && createPortal(
        <Modal open onClose={() => setTour(false)} title={`${cat.name} — 360° View`} size="lg">
          <RoomTour cat={cat} height={440} />
        </Modal>,
        document.body,
      )}
      <div className="room-body">
        <Link to={`/rooms/${cat.id}${query}`}><h3>{cat.name}</h3></Link>
        <div className="rc-price">{inr(cat.rate)}<small> /night</small></div>
        <div className="rc-meta">
          <span><Users size={16} /> {cat.adults} Adults · {cat.children || 0} Child</span>
          <span><BedDouble size={16} /> {cat.bed}</span>
        </div>
        <div className="rc-chips">{cat.amenities.slice(0, 4).map((a) => <span key={a}>{a}</span>)}</div>
        {soldOut
          ? <button className="btn btn-light w-full rc-btn" disabled>Unavailable</button>
          : <Link to={`/book?room=${cat.id}${query.replace('?', '&')}`} className="btn btn-primary w-full rc-btn">Book Now</Link>}
      </div>
    </div>
  );
}

