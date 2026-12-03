// Same room rules as the server (backend/app/services/engine.py), so the screens never offer
// what the server would refuse. The server still makes the final decision.
import { TODAY, addDays, overlaps } from './helpers';

const UNSELLABLE = ['Maintenance', 'Blocked'];

/** A checked-in guest holds the room until they are checked out, even past the planned date. */
const stayEnd = (b) => (b.status === 'Checked-in' && b.checkOut <= TODAY ? addDays(TODAY, 1) : b.checkOut);
const clash = (stays, ci, co) => stays.some(([i, o]) => overlaps(ci, co, i, o));
const days = (from, to) => Math.round((new Date(to) - new Date(from)) / 86400000);

/** Give every booking one room for its whole stay. `pin` hands that room to [ci, co) first. */
function place(rooms, bookings, ci, co, pin) {
  const plan = new Map(rooms.filter((r) => !UNSELLABLE.includes(r.status)).map((r) => r.no).sort().map((no) => [no, []]));
  if (pin) plan.get(pin).push([ci, co]);
  const waiting = [];
  bookings.forEach((b) => {
    const stay = [b.checkIn, stayEnd(b)];
    if (stay[1] <= (ci < TODAY ? ci : TODAY)) return;
    if (plan.has(b.roomNo)) plan.get(b.roomNo).push(stay);
    else waiting.push(stay);
  });
  let unplaced = 0;
  waiting.sort().forEach(([i, o]) => {
    // share rooms already used during the requested dates, then pack back-to-back
    const score = (no) => (clash(plan.get(no), ci, co) ? 0 : 100000) + Math.min(10000, ...plan.get(no).filter(([, end]) => end <= i).map(([, end]) => days(end, i)));
    const fits = [...plan.keys()].filter((no) => !clash(plan.get(no), i, o));
    if (!fits.length) { if (overlaps(ci, co, i, o)) unplaced += 1; return; }
    plan.get(fits.reduce((a, b) => (score(b) < score(a) ? b : a))).push([i, o]);
  });
  return { free: [...plan.keys()].filter((no) => !clash(plan.get(no), ci, co)), unplaced };
}

/** `rooms` of one category and the bookings of that category which hold inventory. */
export function countFree(rooms, bookings, ci, co) {
  const { free, unplaced } = place(rooms, bookings, ci, co);
  return Math.max(0, free.length - unplaced);
}

/** Room numbers that can be handed out without leaving another booking roomless. */
export function roomsToAssign(rooms, bookings, ci, co, ownRoomNo) {
  const start = ci > TODAY ? ci : TODAY;
  const { unplaced } = place(rooms, bookings, start, co);
  return rooms.filter((r) => !UNSELLABLE.includes(r.status)
    // arriving today: the room must be ready now. Later arrival: today's housekeeping state does not matter.
    && (ci > TODAY || r.status === 'Available' || (r.status === 'Reserved' && ownRoomNo === r.no))
    && !bookings.some((b) => b.roomNo === r.no && overlaps(start, co, b.checkIn, stayEnd(b)))
    && place(rooms, bookings, start, co, r.no).unplaced <= unplaced);
}
