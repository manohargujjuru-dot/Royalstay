import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { StatCard, PageHead, Badge, Pills } from '../../components/ui';
import { BarChart, AreaChart, Donut } from '../../components/charts';
import { useStore } from '../../context/HotelStore';
import { useAuth } from '../../context/AuthContext';
import { inr, inrShort, fmtShort, getCategory, payStatus, TODAY, TODAY_LABEL } from '../../utils/helpers';

export default function AdminDashboard() {
  const { rooms, bookings, txns, serviceRequests, categories, monthly: MONTHLY = [] } = useStore();
  const { user } = useAuth();
  const [metric, setMetric] = useState('Revenue');
  const [k, format] = { Revenue: ['revenue', inrShort], Occupancy: ['occ', (v) => `${v}%`], Bookings: ['total', (v) => v] }[metric];
  const trend = MONTHLY.map((m) => ({ ...m, total: m.online + m.offline }));
  const count = (s) => rooms.filter((r) => r.status === s).length;
  const live = bookings.filter((b) => b.status !== 'Cancelled');
  const revenue = txns.filter((t) => t.type === 'Payment').reduce((s, t) => s + t.amount, 0) - txns.filter((t) => t.type === 'Refund').reduce((s, t) => s + t.amount, 0);
  const pending = live.reduce((s, b) => s + Math.max(0, b.payment.total - b.payment.paid), 0);
  const svcRevenue = serviceRequests.filter((r) => r.status !== 'Cancelled').reduce((s, r) => s + r.charge, 0);
  const todays = bookings.filter((b) => b.createdAt === TODAY).length;
  const occPct = Math.round((count('Occupied') / rooms.length) * 100);

  const byCat = categories.map((c) => ({ label: c.name.split(' ')[0], total: rooms.filter((r) => r.categoryId === c.id).length, occ: rooms.filter((r) => r.categoryId === c.id && r.status === 'Occupied').length }));

  return (
    <>
      <PageHead title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`} sub={`Here's what's happening at Royal Stay today — ${TODAY_LABEL}`}>
        <Link to="/app/reports" className="btn btn-light">View Reports</Link>
        <Link to="/app/walk-in" className="btn btn-gold">+ New Booking</Link>
      </PageHead>

      <div className="grid g-4 mb-24">
        <StatCard icon="BedDouble" label="Total Rooms" value={rooms.length} />
        <StatCard icon="DoorOpen" label="Available Rooms" value={count('Available')} tone="green" />
        <StatCard icon="KeyRound" label="Occupied Rooms" value={count('Occupied')} tone="gold" delta={`${occPct}% occupancy`} />
        <StatCard icon="CalendarClock" label="Reserved Rooms" value={count('Reserved')} tone="purple" />
        <StatCard icon="CalendarPlus" label="Today's Bookings" value={todays} tone="navy" />
        <StatCard icon="CalendarCheck" label="Total Bookings" value={bookings.length} tone="green" />
        <StatCard icon="CalendarX" label="Cancelled Bookings" value={bookings.filter((b) => b.status === 'Cancelled').length} tone="red" />
        <StatCard icon="IndianRupee" label="Total Revenue" value={inrShort(revenue)} tone="gold" />
      </div>

      <div className="grid g-3 mb-24">
        <StatCard icon="Hourglass" label="Pending Payments" value={inr(pending)} tone="amber" />
        <StatCard icon="Gem" label="Additional Service Revenue" value={inr(svcRevenue)} tone="purple" />
        <StatCard icon="Wrench" label="Rooms Under Maintenance" value={count('Maintenance') + count('Blocked')} tone="red" />
      </div>

      <div className="split mb-24" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(300px,1fr)' }}>
        <div className="card">
          <div className="card-head"><h3>{metric} trend (last 6 months)</h3><Pills options={['Revenue', 'Bookings', 'Occupancy']} value={metric} onChange={setMetric} /></div>
          <div className="card-body"><AreaChart key={metric} data={trend} k={k} label={metric} format={format} height={230} /></div>
        </div>
        <div className="card">
          <div className="card-head"><h3>Room status</h3></div>
          <div className="card-body">
            <Donut center={`${occPct}%`} sub="Occupied" segments={[
              { label: 'Available', value: count('Available'), color: '#10B981' },
              { label: 'Occupied', value: count('Occupied'), color: '#092647' },
              { label: 'Reserved', value: count('Reserved'), color: '#3B82F6' },
              { label: 'Cleaning', value: count('Cleaning'), color: '#F59E0B' },
              { label: 'Maintenance', value: count('Maintenance') + count('Blocked'), color: '#EF4444' },
            ]} />
          </div>
        </div>
      </div>

      <div className="grid g-2 mb-24">
        <div className="card">
          <div className="card-head"><h3>Bookings: Online vs Offline</h3></div>
          <div className="card-body"><BarChart data={MONTHLY} keys={['online', 'offline']} labels={['Online', 'Walk-in / Offline']} /></div>
        </div>
        <div className="card">
          <div className="card-head"><h3>Occupancy by category (today)</h3></div>
          <div className="card-body col gap-16">
            {byCat.map((c) => (
              <div key={c.label}>
                <div className="row between small mb-8"><b>{c.label}</b><span className="muted">{c.occ} / {c.total} occupied</span></div>
                <div className="progress"><div style={{ width: `${(c.occ / c.total) * 100}%`, background: 'linear-gradient(90deg,#092647,#D4AF37)' }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h3>Recent reservations</h3><Link to="/app/bookings" className="btn btn-ghost btn-sm">View all <ArrowRight size={14} /></Link></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Booking ID</th><th>Guest</th><th>Room</th><th>Stay</th><th>Channel</th><th>Amount</th><th>Payment</th><th>Status</th></tr></thead>
            <tbody>
              {bookings.slice(0, 7).map((b) => (
                <tr key={b.id}>
                  <td className="booking-id">{b.id}</td>
                  <td><b>{b.guest.name}</b><div className="xs muted">{b.guest.phone}</div></td>
                  <td>{getCategory(b.categoryId)?.name}{b.roomNo && <div className="xs muted">Room {b.roomNo}</div>}</td>
                  <td className="small">{fmtShort(b.checkIn)} → {fmtShort(b.checkOut)}</td>
                  <td><Badge>{b.channel}</Badge></td>
                  <td><b>{inr(b.payment.total)}</b></td>
                  <td><Badge>{payStatus(b.payment)}</Badge></td>
                  <td><Badge>{b.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
