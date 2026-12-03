import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { Check, Users, BedDouble, Maximize, Baby, CalendarDays, AlertCircle } from 'lucide-react';
import { PageHero, SearchBox, RoomCard } from '../../components/public';
import RoomTour from '../../components/tour';
import { Img, Pills } from '../../components/ui';
import { useStore } from '../../context/HotelStore';
import { IMG } from '../../data/mock';
import { inr, nights, fmtDate, TODAY, addDays, stayGaps, fmtShort, roomFits, EXTRA_CHILDREN } from '../../utils/helpers';

function NextFree({ id, q, availableCount }) {
  const { full, next } = stayGaps(availableCount, id, q.in, q.out);
  return (
    <div className="notice red xs mt-8">
      <AlertCircle size={14} />
      <span>
        {full.length ? `Fully booked on ${full.map(fmtShort).join(', ')}. ` : 'No single room is free for the whole stay. '}
        {next && <Link to={`/rooms?in=${next.in}&out=${next.out}&adults=${q.adults}&children=${q.children}`}><b>Next free: {fmtShort(next.in)} → {fmtShort(next.out)}</b></Link>}
      </span>
    </div>
  );
}

export function Rooms() {
  const { categories, availableCount } = useStore();
  const [sp] = useSearchParams();
  const q = { in: sp.get('in'), out: sp.get('out'), adults: Number(sp.get('adults') || 0), children: Number(sp.get('children') || 0) };
  const searching = q.in && q.out;
  const [sort, setSort] = useState('Price: Low to High');
  // every Check Availability gives a new location key: redraw the cards and bring them into view
  const { key } = useLocation();
  const results = useRef(null);
  useEffect(() => { if (searching) results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  let list = categories.filter((c) => c.status === 'Active').map((c) => ({ c, avail: searching ? availableCount(c.id, q.in, q.out) : null, fits: !searching || roomFits(c, q.adults, q.children) }));
  list.sort((a, b) => (sort === 'Price: Low to High' ? a.c.rate - b.c.rate : b.c.rate - a.c.rate));
  const query = searching ? `?in=${q.in}&out=${q.out}&adults=${q.adults}&children=${q.children}` : '';

  return (
    <>
      <PageHero title="Our Rooms & Suites" sub="Luxury stays for every traveler" image={categories.find((c) => c.id === 'suite')?.images[0] || IMG.resort} crumb="Rooms & Suites" />
      <div className="container search-float"><SearchBox initial={searching ? q : {}} /></div>
      <section className="section-sm" ref={results} style={{ scrollMarginTop: 80 }}>
        <div className="container">
          <div className="row between wrap mb-24">
            <div>
              {searching ? (
                <>
                  <h2 style={{ fontSize: 22 }}>Available rooms</h2>
                  <p className="muted small row gap-8"><CalendarDays size={15} /> {fmtDate(q.in)} → {fmtDate(q.out)} · {nights(q.in, q.out)} night(s) · {q.adults} adult(s), {q.children} child(ren)</p>
                </>
              ) : <h2 style={{ fontSize: 22 }}>All room categories</h2>}
            </div>
            <Pills options={['Price: Low to High', 'Price: High to Low']} value={sort} onChange={setSort} />
          </div>
          <div key={key} className="grid rooms-grid refresh-in">
            {list.map(({ c, avail, fits }) => (
              <div key={c.id} style={{ position: 'relative' }}>
                <RoomCard cat={c} avail={fits ? avail : 0} query={query} reason={fits ? undefined : 'Too small for your group'} />
                {searching && fits && q.children > c.children && (
                  <div className="notice gold xs mt-8"><b>Extra bed recommended</b>&nbsp;· {inr(c.extraBed)} per night</div>
                )}
                {searching && fits && !avail && <NextFree id={c.id} q={q} availableCount={availableCount} />}
                {searching && !fits &&<div className="notice red xs mt-8"><AlertCircle size={14} /> Max {c.adults} adults / {c.children + EXTRA_CHILDREN} children</div>}
                {searching && fits && avail > 0 && (
                  <div className="notice gold xs mt-8"><b>Total for {nights(q.in, q.out)} night(s): {inr(c.rate * nights(q.in, q.out))}</b>&nbsp;+ taxes</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function RoomDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { categories, availableCount, loading } = useStore();
  const cat = categories.find((c) => c.id === id);
  const [img, setImg] = useState(0);
  const [view, setView] = useState('360° Tour');
  const [d, setD] = useState({ in: sp.get('in') || TODAY, out: sp.get('out') || addDays(TODAY, 2) });
  if (!cat && loading) return <div className="container section center muted">Loading room…</div>;
  if (!cat) return <Navigate to="/rooms" replace />;
  const n = nights(d.in, d.out);
  const avail = n > 0 ? availableCount(cat.id, d.in, d.out) : 0;

  return (
    <>
      <PageHero title={cat.name} sub={cat.desc} image={cat.images[0]} crumb={<><Link to="/rooms">Rooms</Link> / {cat.name}</>} />
      <section className="section-sm">
        <div className="container split">
          <div className="col gap-24">
            <div className="row between wrap">
              <Pills options={['360° Tour', 'Photos', ...(cat.videos?.length ? ['Videos'] : [])]} value={view} onChange={setView} />
              <span className="muted small">Drag to look around · Ctrl + scroll or pinch to zoom</span>
            </div>
            {view === '360° Tour' && <RoomTour cat={cat} />}
            {view === 'Photos' && (
              <>
                <div className="media-main"><Img src={cat.images[img] || cat.images[0]} alt={cat.name} /></div>
                <div className="media-thumbs">
                  {cat.images.map((s, i) => (
                    <button key={i} onClick={() => setImg(i)} className={img === i ? 'on' : ''} aria-label={`Photo ${i + 1}`}><Img src={s} /></button>
                  ))}
                </div>
              </>
            )}
            {view === 'Videos' && <div className="col gap-16">{cat.videos.map((v) => <video key={v} src={v} controls preload="metadata" className="media-video" />)}</div>}
            <div className="card card-pad">
              <h3 className="serif" style={{ fontSize: 22 }}>Room Overview</h3>
              <p className="muted mt-8">{cat.desc}</p>
              <div className="grid g-4 mt-16" style={{ gap: 12 }}>
                {[[Users, 'Adults', cat.adults], [Baby, 'Children', cat.children], [BedDouble, 'Bed', cat.bed], [Maximize, 'Size', `${cat.size} sq.ft`]].map(([I, l, v]) => (
                  <div key={l} className="card" style={{ padding: 14, background: 'var(--light-blue)', border: 'none' }}><I size={18} className="navy" /><div className="xs muted mt-8">{l}</div><b className="navy small">{v}</b></div>
                ))}
              </div>
              <h4 className="mt-24 mb-8">Room Amenities</h4>
              <div className="amen-list">{cat.amenities.map((a) => <div key={a} className="amen-item"><Check size={16} className="gold" /> <span>{a}</span></div>)}</div>
              <h4 className="mt-24 mb-8">Good to know</h4>
              <ul className="muted small" style={{ paddingLeft: 18, lineHeight: 1.9 }}>
                <li>Extra bed available at {inr(cat.extraBed)} per night.</li>
                <li>Valid photo ID required for all adult guests (upload during booking).</li>
                <li>Free cancellation up to 7 days before check-in. <Link to="/policies/cancellation" className="gold">View policy</Link></li>
              </ul>
            </div>
          </div>

          <aside className="card card-pad" style={{ position: 'sticky', top: 96 }}>
            <div className="price">{inr(cat.rate)}<small> / night</small></div>
            <p className="xs muted">Excluding 12% GST</p>
            <div className="col gap-16 mt-16">
              <div className="field"><label>Check-in</label><input type="date" className="input" min={TODAY} value={d.in} onChange={(e) => setD({ ...d, in: e.target.value })} /></div>
              <div className="field"><label>Check-out</label><input type="date" className="input" min={addDays(d.in, 1)} value={d.out} onChange={(e) => setD({ ...d, out: e.target.value })} /></div>
              {n > 0 ? (
                <div className={`notice ${avail ? 'green' : 'red'}`}>{avail ? `✓ ${avail} room(s) available for your dates` : 'Sold out for selected dates — try other dates.'}</div>
              ) : <div className="notice red">Choose a valid date range.</div>}
              <div className="summary-line"><span>{inr(cat.rate)} × {n} night(s)</span><b>{inr(cat.rate * n)}</b></div>
              <Link to={`/book?room=${cat.id}&in=${d.in}&out=${d.out}`} className={`btn btn-gold btn-lg w-full ${!avail ? 'disabled' : ''}`} style={!avail ? { pointerEvents: 'none', opacity: 0.5 } : undefined}>Book This Room</Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
