import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CalendarDays, LogIn, LogOut } from 'lucide-react';
import { PageHead, Badge, Modal, Pills } from '../../components/ui';
import { BookingDetailBody } from '../public/Account';
import { useStore } from '../../context/HotelStore';
import { addDays, fmtShort, getCategory, stayEnded, arrivesLater, canCheckInNow, TODAY } from '../../utils/helpers';

const ACTIVE = ['Confirmed', 'Checked-in', 'Checked-out', 'Pending'];
// dates are plain YYYY-MM-DD days, so they are always formatted in UTC
const show = (d, options) => new Date(d).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
const shiftMonth = (d, by) => { const [y, m] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10); };
const TONE = { Confirmed: 'cal-confirmed', 'Checked-in': 'cal-inhouse', 'Checked-out': 'cal-out', Pending: 'cal-pending' };

/** Tape chart: rooms × days, with every stay drawn as a bar. Unassigned bookings get their own lane per category. */
export default function RoomCalendar() {
  const { rooms, bookings, categories } = useStore();
  const [span, setSpan] = useState(() => (window.innerWidth <= 640 ? '7 days' : '14 days'));
  const days = span === '7 days' ? 7 : span === '14 days' ? 14 : 30;
  const [start, setStart] = useState(addDays(TODAY, -2));
  const [view, setView] = useState(null);
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => addDays(start, i)), [start, days]);
  const end = dates[dates.length - 1];
  // consecutive days of the same month share one heading
  const months = dates.reduce((list, day, i) => {
    const last = list[list.length - 1];
    if (last && last.key === day.slice(0, 7)) last.n += 1;
    else list.push({ key: day.slice(0, 7), day, at: i, n: 1 });
    return list;
  }, []);

  const inWindow = bookings.filter((b) => ACTIVE.includes(b.status) && b.checkIn <= end && b.checkOut > start);
  const col = (d) => Math.max(0, Math.round((new Date(d) - new Date(start)) / 86400000));
  const bar = (b) => {
    const from = col(b.checkIn < start ? start : b.checkIn);
    const to = Math.min(days, col(b.checkOut));
    return { gridColumn: `${from + 2} / ${Math.max(from + 1, to) + 2}`, cutLeft: b.checkIn < start, cutRight: col(b.checkOut) > days };
  };
  const occupancy = dates.map((d) => {
    const n = inWindow.filter((b) => b.checkIn <= d && b.checkOut > d && b.status !== 'Checked-out').length;
    return Math.round((n / (rooms.length || 1)) * 100);
  });

  const lanes = categories.flatMap((c) => {
    const rs = rooms.filter((r) => r.categoryId === c.id);
    const unassigned = inWindow.filter((b) => b.categoryId === c.id && !b.roomNo);
    return [
      { header: c },
      ...rs.map((r) => ({ room: r, stays: inWindow.filter((b) => b.roomNo === r.no) })),
      ...(unassigned.length ? [{ unassigned: c, stays: unassigned }] : []),
    ];
  });

  return (
    <>
      <PageHead title="Room Calendar" sub="Every room and every stay at a glance — click a booking for details & actions.">
        <Pills options={['7 days', '14 days', '30 days']} value={span} onChange={setSpan} />
        <div className="row gap-4">
          <button className="btn btn-light btn-icon" onClick={() => setStart(addDays(start, -7))} aria-label="Previous week"><ChevronLeft size={18} /></button>
          <button className="btn btn-light btn-sm" onClick={() => setStart(addDays(TODAY, -2))}><CalendarDays size={15} /> Today</button>
          <button className="btn btn-light btn-icon" onClick={() => setStart(addDays(start, 7))} aria-label="Next week"><ChevronRight size={18} /></button>
        </div>
      </PageHead>

      <div className="legend mb-16">
        <span><i className="cal-confirmed" /> Confirmed</span><span><i className="cal-inhouse" /> In-house</span>
        <span><i className="cal-out" /> Checked-out</span><span><i className="cal-pending" /> Awaiting payment</span>
      </div>

      <div className="cal-bar-top mb-16">
        <div className="row gap-4">
          <button className="btn btn-light btn-sm" onClick={() => setStart(shiftMonth(start, -1))}><ChevronLeft size={15} /> Month</button>
          <input type="month" className="input" aria-label="Choose month and year" value={start.slice(0, 7)} onChange={(e) => e.target.value && setStart(`${e.target.value}-01`)} />
          <button className="btn btn-light btn-sm" onClick={() => setStart(shiftMonth(start, 1))}>Month <ChevronRight size={15} /></button>
        </div>
        <h3>{show(start, { day: 'numeric', month: 'long', year: 'numeric' })} – {show(end, { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
      </div>

      <div className="card cal-wrap">
        <div className="cal-grid" style={{ "--days": days, gridTemplateColumns: `150px repeat(${days}, minmax(${days > 14 ? 38 : 58}px, 1fr))` }}>
          <div className="cal-corner" style={{ gridColumn: 1, gridRow: '1 / span 2' }}>Room</div>
          {months.map((m) => (
            <div key={m.key} className="cal-month" style={{ gridColumn: `${m.at + 2} / span ${m.n}`, gridRow: 1 }}>
              {show(m.day, m.n > 2 ? { month: 'long', year: 'numeric' } : m.n > 1 ? { month: 'short', year: '2-digit' } : { month: 'short' })}
            </div>
          ))}
          {dates.map((d, i) => {
            const weekday = new Date(d).getUTCDay();
            return (
              <div key={d} className={`cal-day ${d === TODAY ? 'today' : ''} ${[0, 6].includes(weekday) ? 'weekend' : ''}`} style={{ gridColumn: i + 2, gridRow: 2 }} title={show(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
                <div className="xs muted">{show(d, { weekday: 'short' })}</div>
                <b>{Number(d.slice(8))}</b>
                <div className="xs muted">{show(d, { month: 'short' })}</div>
                <div className="cal-occ" title={`${occupancy[i]}% occupied`}><div style={{ width: `${occupancy[i]}%` }} /></div>
              </div>
            );
          })}

          {lanes.map((lane, li) => {
            if (lane.header) return <div key={`h${li}`} className="cal-cat" style={{ gridColumn: `1 / ${days + 2}` }}>{lane.header.name}</div>;
            const label = lane.room ? (
              <div className="cal-room"><b>{lane.room.no}</b><Badge>{lane.room.status}</Badge></div>
            ) : <div className="cal-room" style={{ gridRow: `1 / span ${lane.stays.length}` }}><span className="xs muted">Unassigned · {getCategory(lane.unassigned.id)?.name.split(' ')[0]}</span></div>;
            return (
              <div key={`l${li}`} className="cal-lane" style={{ gridColumn: `1 / ${days + 2}` }}>
                {label}
                {dates.map((d) => <div key={d} className={`cal-cell ${d === TODAY ? 'today' : ''}`} style={{ gridColumn: col(d) + 2, gridRow: 1 }} />)}
                {lane.stays.map((b, si) => {
                  const g = bar(b);
                  return (
                    <button key={b.id} className={`cal-bar ${TONE[b.status]} ${g.cutLeft ? 'cut-l' : ''} ${g.cutRight ? 'cut-r' : ''}`} style={{ gridColumn: g.gridColumn, gridRow: lane.unassigned ? si + 1 : 1 }}
                      onClick={() => setView(b)} title={`${b.id} · ${b.guest.name} · ${fmtShort(b.checkIn)} → ${fmtShort(b.checkOut)}`}>
                      <span>{b.guest.name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <Modal open={!!view} onClose={() => setView(null)} title="Reservation" size="lg" footer={view && <>
        {stayEnded(view) && <span className="small" style={{ color: 'var(--error)', marginRight: 'auto' }}>Stay ended {fmtShort(view.checkOut)}, guest did not arrive. Cancel it from Bookings.</span>}
        {arrivesLater(view) && <span className="small muted" style={{ marginRight: 'auto' }}>Check-in opens on the arrival date, {fmtShort(view.checkIn)}.</span>}
        {canCheckInNow(view) && <Link to={`/app/check-in?id=${view.id}`} className="btn btn-primary"><LogIn size={15} /> Check-in</Link>}
        {view.status === 'Checked-in' && <Link to={`/app/check-out?id=${view.id}`} className="btn btn-gold"><LogOut size={15} /> Check-out</Link>}
        <button className="btn btn-light" onClick={() => setView(null)}>Close</button>
      </>}>
        {view && <BookingDetailBody bk={view} />}
      </Modal>
    </>
  );
}
