// Warns the front desk when an in-house guest's check-out time is near or has passed.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, ChevronDown, LogOut } from 'lucide-react';
import { useToast } from './ui';
import { useStore } from '../context/HotelStore';
import { API_MODE } from '../api/client';
import { useHotel } from '../utils/hotel';
import { fmtShort, TODAY } from '../utils/helpers';
import '../styles/checkout-alerts.css';

const SOON_MINUTES = 60;

/** "11:00 AM" or "13:30" as minutes after midnight (11 AM if it cannot be read). */
function minutesOf(text) {
  const [, h, m, half] = String(text).match(/(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/i) || [];
  if (h === undefined) return 11 * 60;
  const hour = half ? (Number(h) % 12) + (/p/i.test(half) ? 12 : 0) : Number(h);
  return hour * 60 + Number(m || 0);
}

/** In-house guests who are overdue or due within the next hour. Re-checked every 30 seconds. */
export function useDueCheckouts() {
  const { bookings } = useStore();
  const { checkOutTime } = useHotel();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return useMemo(() => {
    const today = API_MODE ? now.toLocaleDateString('en-CA') : TODAY; // demo data lives on a fixed day
    const minute = now.getHours() * 60 + now.getMinutes();
    const out = minutesOf(checkOutTime);
    return bookings.filter((b) => b.status === 'Checked-in' && b.checkOut <= today).map((b) => {
      const late = b.checkOut < today || minute >= out;
      return { b, late, soon: !late && minute >= out - SOON_MINUTES };
    }).filter((x) => x.late || x.soon).sort((a, b) => a.b.checkOut.localeCompare(b.b.checkOut));
  }, [bookings, checkOutTime, now]);
}

const SHOWN = 'royalstay-checkout-alerted';

/** Pop-up once for each guest who becomes due (and once more when overdue), on any front-desk screen. */
export function CheckoutPopups() {
  const due = useDueCheckouts();
  const toast = useToast();
  useEffect(() => {
    const seen = new Set(JSON.parse(sessionStorage.getItem(SHOWN) || '[]'));
    const fresh = due.filter((x) => !seen.has(`${x.b.id}:${x.late}`));
    if (!fresh.length) return;
    fresh.forEach((x) => seen.add(`${x.b.id}:${x.late}`));
    sessionStorage.setItem(SHOWN, JSON.stringify([...seen]));
    const one = fresh[0];
    toast({
      type: 'info', duration: 12000, title: 'Check-out time',
      message: fresh.length === 1 ? `Room ${one.b.roomNo} · ${one.b.guest.name} is ${one.late ? 'past' : 'near'} check-out time` : `${fresh.length} guests are due for check-out. See the Reception Desk.`,
    });
  }, [due, toast]);
  return null;
}

/** One line on the Reception Desk; click it to open the list. */
export default function CheckoutAlerts() {
  const due = useDueCheckouts();
  const { checkOutTime } = useHotel();
  const [open, setOpen] = useState(false);
  if (!due.length) return null;
  const late = due.filter((x) => x.late).length;
  return (
    <div className="co-alerts mb-24" role="alert">
      <button type="button" className="co-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <AlarmClock size={18} /> <b>Check-out alerts ({due.length})</b>
        <span className="co-sum">{[late && `${late} overdue`, due.length - late && `${due.length - late} due soon`].filter(Boolean).join(' · ')}</span>
        <small>Check-out time {checkOutTime}</small>
        <ChevronDown size={18} className="co-arrow" />
      </button>
      {open && due.map(({ b, late }) => (
        <div key={b.id} className={`co-row ${late ? 'late' : 'soon'}`}>
          <b className="co-room">{b.roomNo}</b>
          <div className="co-who"><b>{b.guest.name}</b><span>{b.id} · {b.guest.phone} · due {fmtShort(b.checkOut)}</span></div>
          <span className="co-tag">{late ? 'Overdue' : 'Due soon'}</span>
          <Link to={`/app/check-out?id=${b.id}`} className="btn btn-gold btn-sm"><LogOut size={14} /> Check-out</Link>
        </div>
      ))}
    </div>
  );
}
