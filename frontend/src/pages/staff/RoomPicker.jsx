// Live room boxes for the walk-in desk: which rooms are free or booked for the chosen dates.
import { useStore } from '../../context/HotelStore';
import { fmtShort, overlaps, addDays, TODAY, roomFits, EXTRA_CHILDREN } from '../../utils/helpers';
import '../../styles/roompicker.css';

const HOLDS = ['Confirmed', 'Checked-in', 'Pending'];
// a guest who has not been checked out still holds the room
const stayEnd = (b) => (b.status === 'Checked-in' && b.checkOut <= TODAY ? addDays(TODAY, 1) : b.checkOut);

export default function RoomPicker({ checkIn, checkOut, adults, kids, categoryId, onPick, onShowAll }) {
  const { rooms, bookings, categories, assignableRooms } = useStore();
  const valid = checkOut > checkIn;
  const groups = categories.filter((c) => !categoryId || c.id === categoryId).map((c) => {
    const free = new Set(valid ? assignableRooms(c.id, checkIn, checkOut).map((r) => r.no) : []);
    const fits = roomFits(c, adults, kids);
    const live = bookings.filter((b) => b.categoryId === c.id && HOLDS.includes(b.status) && overlaps(checkIn, checkOut, b.checkIn, stayEnd(b)));
    const boxes = rooms.filter((r) => r.categoryId === c.id).sort((a, b) => a.no.localeCompare(b.no)).map((r) => {
      const stay = live.find((b) => b.roomNo === r.no);
      if (['Maintenance', 'Blocked'].includes(r.status)) return { no: r.no, tone: 'off', label: r.status };
      if (stay) return { no: r.no, tone: 'booked', label: 'Booked', note: `${stay.guest.name} · ${fmtShort(stay.checkIn)} → ${fmtShort(stay.checkOut)}` };
      if (free.has(r.no)) return fits ? { no: r.no, tone: 'free', label: 'Available' } : { no: r.no, tone: 'off', label: 'Too small', note: `Takes ${c.adults} adults, ${c.children + EXTRA_CHILDREN} children` };
      // free on paper, but either not cleaned yet or needed for a booking that has no room number
      if (checkIn <= TODAY && r.status !== 'Available') return { no: r.no, tone: 'wait', label: r.status, note: 'Not ready for arrival now' };
      return { no: r.no, tone: 'wait', label: 'Held', note: 'Needed for a booking without a room number' };
    });
    return { c, boxes, unassigned: live.filter((b) => !b.roomNo).length };
  });
  const count = (tone) => groups.reduce((s, g) => s + g.boxes.filter((b) => b.tone === tone).length, 0);

  return (
    <div className="rp">
      <div className="rp-legend">
        <span className="free">Available <b>{count('free')}</b></span>
        <span className="booked">Booked <b>{count('booked')}</b></span>
        <span className="wait">Not ready / held <b>{count('wait')}</b></span>
        <span className="off">Not usable <b>{count('off')}</b></span>
      </div>
      {categoryId && <button type="button" className="btn btn-ghost btn-sm" onClick={onShowAll}>Show all room types</button>}
      {!valid && <div className="err">Check-out must be after check-in</div>}
      {valid && groups.map(({ c, boxes, unassigned }) => (
        <section key={c.id}>
          <h4>{c.name}{unassigned > 0 && <small>{unassigned} booking(s) not yet given a room</small>}</h4>
          <div className="rp-grid">
            {boxes.map((b) => (
              <button type="button" key={b.no} className={`rp-box ${b.tone}`} disabled={b.tone !== 'free'} onClick={() => onPick(c.id, b.no)} title={`Room ${b.no}: ${b.label}${b.note ? ` — ${b.note}` : ''}`}>
                <b>{b.no}</b>
                <span>{b.label}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
