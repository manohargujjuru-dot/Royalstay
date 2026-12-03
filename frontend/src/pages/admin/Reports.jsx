import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Calendar } from 'lucide-react';
import { PageHead, Badge, StatCard, exportCSV, Pills, usePaged } from '../../components/ui';
import ReportCharts from './ReportCharts';
import { useStore } from '../../context/HotelStore';
import { API_MODE, api, openFile } from '../../api/client';
import { inr, inrShort, fmtDate, fmtShort, getCategory, getService, nights, addDays, TODAY } from '../../utils/helpers';

const REPORTS = [
  ['bookings', 'Booking Report', 'CalendarCheck'],
  ['channel', 'Online vs Offline', 'Globe'],
  ['occupancy', 'Room Occupancy', 'BedDouble'],
  ['revenue', 'Revenue Report', 'IndianRupee'],
  ['payments', 'Payment Report', 'CreditCard'],
  ['cancellations', 'Cancellation & Refund', 'CalendarX'],
  ['customers', 'Customer Report', 'Users'],
  ['services', 'Additional Services', 'Gem'],
  ['checkinout', 'Check-in / Check-out', 'LogIn'],
  ['housekeeping', 'Housekeeping Report', 'Sparkles'],
];

export default function Reports() {
  const { bookings, txns, serviceRequests, rooms, categories, hkTasks, maintenance, monthly: MONTHLY = [] } = useStore();
  const [serverRows, setServerRows] = useState(null);
  const [type, setType] = useState('bookings');
  const [period, setPeriod] = useState('Monthly');
  const [from, setFrom] = useState(addDays(TODAY, -180));
  const [to, setTo] = useState(addDays(TODAY, 30));
  const inRange = (d) => d >= from && d <= to;

  // API mode: rows come from the server (authoritative, includes full history); offline: computed locally
  useEffect(() => {
    if (!API_MODE) return undefined;
    let alive = true;
    const done = (rows) => alive && setServerRows({ key: `${type}|${from}|${to}`, rows });
    api.get(`/reports/${type}?from=${from}&to=${to}`).then((r) => done(r.rows)).catch(() => done([]));
    return () => { alive = false; };
  }, [type, from, to, bookings, txns, serviceRequests, hkTasks, maintenance]);
  const localRows = useMemo(() => {
    const B = bookings.filter((b) => inRange(b.checkIn) || inRange(b.createdAt));
    switch (type) {
      case 'bookings': return B.map((b) => ({ 'Booking ID': b.id, Guest: b.guest.name, Category: getCategory(b.categoryId)?.name, 'Check-in': b.checkIn, 'Check-out': b.checkOut, Nights: nights(b.checkIn, b.checkOut), Channel: b.channel, Status: b.status, Amount: b.payment.total }));
      case 'channel': return ['Online', 'Walk-in'].map((c) => { const x = B.filter((b) => b.channel === c); return { Channel: c, Bookings: x.length, Cancelled: x.filter((b) => b.status === 'Cancelled').length, Revenue: x.reduce((s, b) => s + b.payment.paid, 0), 'Avg Value': Math.round(x.reduce((s, b) => s + b.payment.total, 0) / (x.length || 1)) }; });
      case 'occupancy': return categories.map((c) => { const r = rooms.filter((x) => x.categoryId === c.id); const occ = r.filter((x) => x.status === 'Occupied').length; return { Category: c.name, Rooms: r.length, Occupied: occ, Available: r.filter((x) => x.status === 'Available').length, 'Occupancy %': Math.round((occ / (r.length || 1)) * 100) }; });
      case 'revenue': return categories.map((c) => { const x = B.filter((b) => b.categoryId === c.id && b.status !== 'Cancelled'); return { Category: c.name, Bookings: x.length, 'Room Nights': x.reduce((s, b) => s + nights(b.checkIn, b.checkOut), 0), 'Gross Revenue': x.reduce((s, b) => s + b.payment.total, 0), Collected: x.reduce((s, b) => s + b.payment.paid, 0) }; });
      case 'payments': return txns.filter((t) => inRange(t.date)).map((t) => ({ 'Txn ID': t.id, 'Booking ID': t.bookingId, Guest: t.guest, Type: t.type, Method: t.method, Amount: t.amount, Date: t.date, Status: t.status }));
      case 'cancellations': return bookings.filter((b) => b.status === 'Cancelled').map((b) => ({ 'Booking ID': b.id, Guest: b.guest.name, 'Check-in': b.checkIn, Paid: b.payment.paid, Refunded: b.payment.refunded || 0, Retained: b.payment.paid - (b.payment.refunded || 0), Channel: b.channel }));
      case 'customers': {
        const m = {};
        bookings.forEach((b) => { const k = b.guest.email; m[k] = m[k] || { Guest: b.guest.name, Email: k, Phone: b.guest.phone, Stays: 0, 'Total Spend': 0, 'Last Stay': '' }; m[k].Stays++; m[k]['Total Spend'] += b.payment.paid - (b.payment.refunded || 0); if (b.checkIn > m[k]['Last Stay']) m[k]['Last Stay'] = b.checkIn; });
        return Object.values(m).sort((a, b) => b['Total Spend'] - a['Total Spend']);
      }
      case 'services': return serviceRequests.map((r) => ({ 'Req ID': r.id, Service: getService(r.serviceId)?.name, 'Booking ID': r.bookingId, Guest: r.guest, Schedule: r.schedule, 'Assigned To': r.assignedTo || '—', Status: r.status, Charge: r.charge }));
      case 'checkinout': return bookings.filter((b) => ['Checked-in', 'Checked-out'].includes(b.status)).map((b) => ({ 'Booking ID': b.id, Guest: b.guest.name, Room: b.roomNo, 'Check-in': b.checkedInAt || b.checkIn, 'Check-out': b.checkedOutAt || (b.status === 'Checked-out' ? b.checkOut : '—'), Status: b.status, Balance: Math.max(0, b.payment.total - b.payment.paid) }));
      case 'housekeeping': return [...hkTasks.map((t) => ({ Room: t.room, Task: t.type, 'Assigned To': t.assignedTo || 'Unassigned', Status: t.status, Since: t.since })), ...maintenance.map((m) => ({ Room: m.room, Task: `Maintenance: ${m.issue}`, 'Assigned To': m.reportedBy, Status: m.status, Since: m.date }))];
      default: return [];
    }
  }, [type, bookings, txns, serviceRequests, rooms, categories, hkTasks, maintenance, from, to]);
  const loaded = serverRows?.key === `${type}|${from}|${to}`;
  const data = API_MODE ? (loaded ? serverRows.rows : []) : localRows;

  const trend = useMemo(() => {
    const count = period === 'Monthly' ? 6 : period === 'Weekly' ? 6 : 7;
    return Array.from({ length: count }, (_, i) => {
      const back = count - 1 - i;
      let start; let end; let label;
      if (period === 'Daily') { start = end = addDays(TODAY, -back); label = fmtShort(start); }
      else if (period === 'Weekly') { end = addDays(TODAY, -7 * back); start = addDays(end, -6); label = fmtShort(start); }
      else {
        const [y, m] = TODAY.split('-').map(Number);
        const d = new Date(Date.UTC(y, m - 1 - back, 1));
        start = d.toISOString().slice(0, 10);
        end = `${start.slice(0, 7)}-31`;
        label = d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
      }
      return { m: label, total: bookings.filter((b) => b.createdAt >= start && b.createdAt <= end).length };
    });
  }, [period, bookings]);

  const pick = (p) => {
    setPeriod(p);
    setFrom(addDays(TODAY, p === 'Daily' ? 0 : p === 'Weekly' ? -6 : -29));
    setTo(TODAY);
  };

  const [rows, pager] = usePaged(data, 20);

  const money = ['Amount', 'Revenue', 'Avg Value', 'Gross Revenue', 'Collected', 'Paid', 'Refunded', 'Retained', 'Total Spend', 'Charge', 'Balance'];
  const cell = (k, v) => (money.includes(k) ? inr(v) : ['Status', 'Channel', 'Type'].includes(k) ? <Badge>{v}</Badge> : k.includes('ID') ? <span className="booking-id small">{v}</span> : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : v);
  const title = REPORTS.find((r) => r[0] === type)[1];

  return (
    <>
      <PageHead title="Reports & Analytics" sub="Filter by date range and export any report to Excel or PDF.">
        <button className="btn btn-light" onClick={() => (API_MODE ? openFile(`/reports/${type}?from=${from}&to=${to}&format=xlsx`, `${type}-report.xlsx`) : exportCSV(`${type}-report.csv`, data))}><FileSpreadsheet size={16} /> Export Excel</button>
        <button className="btn btn-primary" onClick={() => (API_MODE ? openFile(`/reports/${type}?from=${from}&to=${to}&format=pdf`, `${type}-report.pdf`) : window.print())}><FileText size={16} /> Export PDF</button>
      </PageHead>

      <div className="grid g-4 mb-24">
        <StatCard icon="IndianRupee" label="Revenue (6 months)" value={inrShort(MONTHLY.reduce((s, m) => s + m.revenue, 0))} tone="gold" />
        <StatCard icon="CalendarCheck" label="Bookings (6 months)" value={MONTHLY.reduce((s, m) => s + m.online + m.offline, 0)} />
        <StatCard icon="Percent" label="Avg Occupancy" value={`${Math.round(MONTHLY.reduce((s, m) => s + m.occ, 0) / (MONTHLY.length || 1))}%`} tone="green" />
        <StatCard icon="Globe" label="Online Share" value={`${Math.round((MONTHLY.reduce((s, m) => s + m.online, 0) / (MONTHLY.reduce((s, m) => s + m.online + m.offline, 0) || 1)) * 100)}%`} tone="purple" />
      </div>

      <div className="card mb-24 card-pad">
        <div className="row wrap" style={{ gap: 8 }}>
          {REPORTS.map(([k, l]) => <button key={k} className={`btn btn-sm ${type === k ? 'btn-primary' : 'btn-light'}`} onClick={() => setType(k)}>{l}</button>)}
        </div>
        <div className="row wrap mt-16" style={{ gap: 16 }}>
          <Pills options={['Daily', 'Weekly', 'Monthly']} value={period} onChange={pick} />
          <div className="row gap-8 small"><Calendar size={16} className="muted" /> From <input type="date" className="input" style={{ width: 160 }} max={to || undefined} value={from} onChange={(e) => e.target.value && setFrom(e.target.value > to ? to : e.target.value)} /> to <input type="date" className="input" style={{ width: 160 }} min={from || undefined} value={to} onChange={(e) => e.target.value && setTo(e.target.value < from ? from : e.target.value)} /></div>
        </div>
      </div>

      <ReportCharts key={type} type={type} rows={data} trend={trend} period={period} monthly={MONTHLY} />

      <div className="card">
        <div className="card-head"><h3>{title}</h3><span className="muted small">{fmtDate(from)} – {fmtDate(to)} · {data.length} rows</span></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{data[0] && Object.keys(data[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => <tr key={i}>{Object.entries(r).map(([k, v]) => <td key={k}>{cell(k, v)}</td>)}</tr>)}
              {!data.length && <tr><td className="center muted" style={{ padding: 40 }}>No records for the selected range</td></tr>}
            </tbody>
          </table>
        </div>
        {pager}
      </div>
    </>
  );
}
