// Graphs for each report. They are drawn from the same rows as the table, so they follow the date filter.
import { AreaChart, BarChart, Donut, HBarChart, SERIES } from '../../components/charts';
import { inr, inrShort, fmtShort } from '../../utils/helpers';

// a colour belongs to a name, so it does not change when the filter changes
const COLOURS = {
  Online: SERIES[0], 'Walk-in': SERIES[1],
  Confirmed: SERIES[0], 'Checked-in': SERIES[2], 'Checked-out': SERIES[6], Cancelled: SERIES[1], Pending: SERIES[3], 'In Progress': SERIES[0], Completed: SERIES[5], Done: SERIES[5],
  UPI: SERIES[0], Card: SERIES[1], Cash: SERIES[2], 'Net Banking': SERIES[3],
};

const sum = (rows, key) => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

/** Total of `value` (or the number of rows) for each different `key`, largest first. */
function group(rows, key, value) {
  const m = new Map();
  rows.forEach((r) => { const k = r[key] || '—'; m.set(k, (m.get(k) || 0) + (value ? Number(r[value]) || 0 : 1)); });
  return [...m].map(([label, v]) => ({ label, value: v })).sort((a, b) => b.value - a.value);
}

/** At most seven slices: the rest are added together as "Other". */
function slices(list) {
  const fixed = list.length > 7 ? [...list.slice(0, 6), { label: 'Other', value: list.slice(6).reduce((s, x) => s + x.value, 0) }] : list;
  const spare = SERIES.filter((c) => !fixed.some((x) => COLOURS[x.label] === c));
  let next = 0;
  return [...fixed].sort((a, b) => a.label.localeCompare(b.label)).map((x) => ({ ...x, color: COLOURS[x.label] || spare[next++] }));
}

const Card = ({ title, children }) => (
  <div className="card"><div className="card-head"><h3>{title}</h3></div><div className="card-body">{children}</div></div>
);

export default function ReportCharts({ type, rows, trend, period, monthly }) {
  const ranked = (key, value) => rows.map((r) => ({ label: String(r[key]), value: Number(r[value]) || 0 })).sort((a, b) => b.value - a.value);
  const charts = {
    bookings: () => (<>
      <Card title={`${period} bookings trend`}><AreaChart data={trend} k="total" label="Bookings created" /></Card>
      <Card title="By status"><Donut sub="bookings" segments={slices(group(rows, 'Status'))} /></Card>
      <Card title="By room category"><HBarChart data={group(rows, 'Category')} /></Card>
    </>),
    channel: () => (<>
      <Card title="Share of bookings"><Donut sub="bookings" segments={slices(group(rows, 'Channel', 'Bookings'))} /></Card>
      <Card title="Revenue by channel"><HBarChart data={ranked('Channel', 'Revenue')} format={inr} /></Card>
      <Card title="Last 6 months"><BarChart data={monthly} keys={['online', 'offline']} labels={['Online', 'Walk-in']} /></Card>
    </>),
    occupancy: () => (<>
      <Card title="Occupancy % by category"><HBarChart data={ranked('Category', 'Occupancy %')} max={100} format={(v) => `${v}%`} /></Card>
      {'Room Nights Sold' in (rows[0] || {})
        ? <Card title="Room nights sold"><HBarChart data={ranked('Category', 'Room Nights Sold')} /></Card>
        : <Card title="Rooms occupied now"><HBarChart data={ranked('Category', 'Occupied')} /></Card>}
      <Card title="Occupancy trend, last 6 months"><AreaChart data={monthly} k="occ" label="Occupancy" format={(v) => `${v}%`} /></Card>
    </>),
    revenue: () => (<>
      <Card title="Monthly revenue, last 6 months"><AreaChart data={monthly} k="revenue" label="Revenue" format={inrShort} /></Card>
      <Card title="Gross revenue by category"><HBarChart data={ranked('Category', 'Gross Revenue')} format={inr} /></Card>
      <Card title="Collected by category"><Donut sub="collected" format={inrShort} segments={slices(ranked('Category', 'Collected'))} /></Card>
    </>),
    payments: () => {
      const paid = rows.filter((r) => r.Type === 'Payment' && r.Status !== 'Failed' && r.Status !== 'Initiated');
      const daily = group(paid, 'Date', 'Amount').sort((a, b) => a.label.localeCompare(b.label)).map((x) => ({ m: fmtShort(x.label), total: x.value }));
      return (<>
        <Card title="Collections by day"><AreaChart data={daily} k="total" label="Collected" format={inrShort} /></Card>
        <Card title="Collections by method"><Donut sub="collected" format={inrShort} segments={slices(group(paid, 'Method', 'Amount'))} /></Card>
      </>);
    },
    cancellations: () => (<>
      <Card title="Money on cancelled bookings"><HBarChart data={['Paid', 'Refunded', 'Retained'].map((k) => ({ label: k, value: sum(rows, k) }))} format={inr} /></Card>
      <Card title="Cancellations by channel"><Donut sub="cancelled" segments={slices(group(rows, 'Channel'))} /></Card>
    </>),
    customers: () => (<>
      <Card title="Top guests by spend"><HBarChart data={ranked('Guest', 'Total Spend').slice(0, 8).map((x, i) => ({ ...x, label: `${i + 1}. ${x.label}` }))} format={inr} /></Card>
      <Card title="New and returning guests"><Donut sub="guests" segments={[
        { label: 'One stay', value: rows.filter((r) => r.Stays === 1).length, color: SERIES[0] },
        { label: 'Returning', value: rows.filter((r) => r.Stays > 1).length, color: SERIES[1] },
      ]} /></Card>
    </>),
    services: () => (<>
      <Card title="Charges by service"><HBarChart data={group(rows.filter((r) => r.Status !== 'Cancelled'), 'Service', 'Charge').slice(0, 8)} format={inr} /></Card>
      <Card title="Requests by status"><Donut sub="requests" segments={slices(group(rows, 'Status'))} /></Card>
    </>),
    checkinout: () => (<>
      <Card title="Guest status"><Donut sub="stays" segments={slices(group(rows, 'Status'))} /></Card>
      <Card title="Bills"><Donut sub="stays" segments={[
        { label: 'Fully paid', value: rows.filter((r) => !r.Balance).length, color: SERIES[0] },
        { label: 'Balance due', value: rows.filter((r) => r.Balance > 0).length, color: SERIES[1] },
      ]} /></Card>
    </>),
    housekeeping: () => (<>
      <Card title="Tasks by status"><Donut sub="tasks" segments={slices(group(rows, 'Status'))} /></Card>
      <Card title="Tasks by staff member"><HBarChart data={group(rows, 'Assigned To').slice(0, 8)} /></Card>
    </>),
  };
  return <div className="chart-cards mb-24">{charts[type]()}</div>;
}
