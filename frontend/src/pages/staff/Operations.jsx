import { useState } from 'react';
import { Wrench, Play, CheckCheck, ClipboardCheck, UserCheck, Plus, Plane, MapPin, Clock, IndianRupee, ShieldCheck, RotateCcw, FileText, Printer, Download, Tag, Pencil, Trash2, Power } from 'lucide-react';
import { PageHead, StatCard, Badge, Modal, Field, Empty, Tabs, Pills, useToast, usePaged, exportCSV } from '../../components/ui';
import { RoomBoard } from '../admin/RoomsAdmin';
import { Invoice } from './FrontOffice';
import SuggestInput from '../../components/SuggestInput';
import { useStore } from '../../context/HotelStore';
import { API_MODE } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { inr, inrShort, fmtDate, fmtShort, getCategory, getService, servicePrice, payStatus, TODAY } from '../../utils/helpers';
import { wholeNumber, rangeError, textError, firstErrors } from '../../utils/validate';
import { useConfirm } from '../../components/ConfirmDialog';

/** Form objects keep their messages in `err`: set one field and clear its message. */
const upd = (setter, obj, k, v) => setter({ ...obj, [k]: v, err: { ...(obj.err || {}), [k]: '' } });
/** Run the checks; when any fail, store them on the form and return true. */
const failed = (setter, obj, checks) => {
  const err = firstErrors(checks);
  if (!Object.keys(err).length) return false;
  setter({ ...obj, err });
  return true;
};
const cls = (base, obj, k) => `${base} ${obj.err?.[k] ? 'invalid' : ''}`;

/* ======================= Housekeeping & maintenance ======================= */
export function Housekeeping() {
  const { hkTasks, rooms, categories, maintenance, users, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('tasks');
  const [report, setReport] = useState(null);
  const staff = users.filter((u) => u.role === 'housekeeping' && u.status === 'Active');
  const catName = (id) => categories.find((c) => c.id === id)?.name || '—';
  const roomCat = (no) => rooms.find((r) => r.no === no)?.categoryId;
  const newReport = (no = '') => setReport({ room: no, category: no ? roomCat(no) || '' : '', issue: '', priority: 'Medium', block: true });
  const isHK = user.role === 'housekeeping';
  const cols = [['Pending', 'Needs cleaning'], ['In Progress', 'Cleaning in progress'], ['Ready for Inspection', 'Awaiting inspection']];

  const submitReport = () => {
    if (failed(setReport, report, {
      room: report.room ? '' : 'Choose a room',
      issue: textError(report.issue, { min: 5, max: 500, what: 'Issue description' }),
    })) return;
    act('MT_REPORT', { ...report, reportedBy: user.name }, user.name);
    toast(`Maintenance logged for room ${report.room}${report.block ? ' — room blocked' : ''}`);
    setReport(null);
  };

  return (
    <>
      <PageHead title="Housekeeping & Maintenance" sub="Rooms move here automatically after check-out. Inspect to make them Available again.">
        <button className="btn btn-danger" onClick={() => newReport()}><Wrench size={16} /> Report Issue</button>
      </PageHead>
      <div className="grid g-4 mb-24">
        <StatCard icon="Sparkles" label="Rooms needing cleaning" value={hkTasks.filter((t) => t.status === 'Pending').length} tone="amber" />
        <StatCard icon="Loader" label="In progress" value={hkTasks.filter((t) => t.status === 'In Progress').length} tone="navy" />
        <StatCard icon="ClipboardCheck" label="Awaiting inspection" value={hkTasks.filter((t) => t.status === 'Ready for Inspection').length} tone="purple" />
        <StatCard icon="Wrench" label="Open maintenance" value={maintenance.filter((m) => m.status !== 'Resolved').length} tone="red" />
      </div>
      <div className="card mb-24" style={{ padding: '0 18px' }}><Tabs tabs={[{ value: 'tasks', label: 'Cleaning Board' }, { value: 'maintenance', label: 'Maintenance', count: maintenance.filter((m) => m.status !== 'Resolved').length }, { value: 'rooms', label: 'All Rooms' }]} value={tab} onChange={setTab} /></div>

      {tab === 'tasks' && (
        <div className="kanban">
          {cols.map(([st, label]) => (
            <div key={st} className="kcol">
              <h4>{label} <Badge tone="b-gray" plain>{hkTasks.filter((t) => t.status === st).length}</Badge></h4>
              {hkTasks.filter((t) => t.status === st).map((t) => {
                const r = rooms.find((x) => x.no === t.room);
                return (
                  <div key={t.room} className="kcard">
                    <div className="row between"><b className="navy" style={{ fontSize: 20 }}>{t.room}</b><Badge tone="b-amber" plain>{t.type}</Badge></div>
                    <div className="xs muted">{getCategory(r?.categoryId)?.name} · since {t.since}</div>
                    <div className="mt-8">
                      {isHK && !t.assignedTo ? (
                        <button className="btn btn-light btn-sm w-full" onClick={() => act('HK_ASSIGN', { room: t.room, staff: user.name })}><UserCheck size={14} /> Assign to me</button>
                      ) : (
                        <select className="select" style={{ padding: '6px 10px', fontSize: 13 }} value={t.assignedTo} onChange={(e) => { act('HK_ASSIGN', { room: t.room, staff: e.target.value }); toast(`Room ${t.room} assigned to ${e.target.value}`); }}>
                          <option value="">— Assign staff —</option>{staff.map((s) => <option key={s.id}>{s.name}</option>)}
                        </select>
                      )}
                    </div>
                    <div className="row gap-8 mt-8">
                      {st === 'Pending' && <button className="btn btn-primary btn-sm w-full" onClick={() => act('HK_STATUS', { room: t.room, status: 'In Progress' })}><Play size={14} /> Start cleaning</button>}
                      {st === 'In Progress' && <button className="btn btn-gold btn-sm w-full" onClick={() => { act('HK_STATUS', { room: t.room, status: 'Ready for Inspection' }); toast(`Room ${t.room} cleaned`); }}><CheckCheck size={14} /> Mark cleaned</button>}
                      {st === 'Ready for Inspection' && <button className="btn btn-success btn-sm w-full" onClick={() => { act('HK_INSPECT', { room: t.room }, user.name); toast(`Room ${t.room} inspected → Available`); }}><ClipboardCheck size={14} /> Inspected · Mark Available</button>}
                    </div>
                  </div>
                );
              })}
              {!hkTasks.some((t) => t.status === st) && <div className="xs muted center" style={{ padding: 24 }}>No rooms</div>}
            </div>
          ))}
        </div>
      )}

      {tab === 'maintenance' && (
        <div className="card"><div className="table-wrap"><table className="table">
          <thead><tr><th>Ticket</th><th>Room</th><th>Issue</th><th>Priority</th><th>Reported</th><th>Status</th><th /></tr></thead>
          <tbody>{maintenance.map((m) => (
            <tr key={m.id}><td className="booking-id small">{m.id}</td><td><b className="navy">{m.room}</b><div className="xs muted">{catName(roomCat(m.room))}</div></td><td>{m.issue}</td><td><Badge>{m.priority}</Badge></td><td className="small">{m.reportedBy}<div className="xs muted">{fmtDate(m.date)}</div></td><td><Badge>{m.status === 'Resolved' ? 'Completed' : m.status}</Badge></td>
              <td className="right">{m.status !== 'Resolved' && !isHK && <button className="btn btn-success btn-sm" onClick={() => { act('MT_RESOLVE', { id: m.id }, user.name); toast(`${m.id} resolved — room sent for inspection`); }}>Resolve</button>}</td></tr>
          ))}</tbody>
        </table>{!maintenance.length && <Empty title="No maintenance tickets" />}</div></div>
      )}

      {tab === 'rooms' && <div className="card card-pad"><RoomBoard rooms={rooms} categories={categories} onClick={(r) => r.status === 'Available' && newReport(r.no)} /></div>}

      <Modal open={!!report} onClose={() => setReport(null)} title="Report Maintenance Issue" footer={<><button className="btn btn-light" onClick={() => setReport(null)}>Cancel</button><button className="btn btn-danger" onClick={submitReport}>Submit</button></>}>
        {report && (
          <div className="form-grid">
            <Field label="Room category">
              <select className="select" value={report.category} onChange={(e) => setReport({ ...report, category: e.target.value, room: roomCat(report.room) === e.target.value ? report.room : '', err: { ...report.err, room: '' } })}>
                <option value="">All categories</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({rooms.filter((r) => r.categoryId === c.id).length} rooms)</option>)}
              </select>
            </Field>
            <Field label="Room *" error={report.err?.room} hint={report.room ? `${catName(roomCat(report.room))} · Floor ${report.room[0]}` : undefined}>
              <select className={cls('select', report, 'room')} value={report.room} onChange={(e) => setReport({ ...report, room: e.target.value, category: roomCat(e.target.value) || report.category, err: { ...report.err, room: '' } })}>
                <option value="">Select room</option>
                {categories.filter((c) => !report.category || c.id === report.category).map((c) => {
                  const list = rooms.filter((r) => r.categoryId === c.id);
                  return list.length ? <optgroup key={c.id} label={c.name}>{list.map((r) => <option key={r.no} value={r.no}>{r.no} — {r.status}</option>)}</optgroup> : null;
                })}
              </select>
            </Field>
            <Field label="Priority" className="full"><select className="select" value={report.priority} onChange={(e) => setReport({ ...report, priority: e.target.value })}>{['Low', 'Medium', 'High'].map((p) => <option key={p}>{p}</option>)}</select></Field>
            <Field label="Issue description *" className="full" error={report.err?.issue} hint={`${report.issue.length}/500`}><textarea className={cls('textarea', report, 'issue')} maxLength={500} value={report.issue} onChange={(e) => upd(setReport, report, 'issue', e.target.value)} placeholder="e.g. Shower leaking, TV remote missing…" /></Field>
            <label className="check full"><input type="checkbox" checked={report.block} onChange={(e) => setReport({ ...report, block: e.target.checked })} /> Block room (set status to Maintenance — not sellable)</label>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ======================= Service requests ======================= */
export function ServiceTasks() {
  const { serviceRequests, users, bookings, services, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const isSvc = user.role === 'service';
  const [scope, setScope] = useState(isSvc ? 'My tasks' : 'All');
  const [status, setStatus] = useState('All');
  const [view, setView] = useState(null);
  const [charge, setCharge] = useState(null);
  const [add, setAdd] = useState(null);
  const [find, setFind] = useState('');
  const staff = users.filter((u) => u.role === 'service');
  const list = serviceRequests.filter((r) => (scope === 'All' || (scope === 'My tasks' ? r.assignedTo === user.name : !r.assignedTo)) && (status === 'All' || r.status === status) && `${r.bookingId} ${r.guest} ${r.room}`.toLowerCase().includes(find.trim().toLowerCase()));

  const [rows, pager] = usePaged(list);

  return (
    <>
      <PageHead title="Service Requests" sub="Fulfil add-on services booked by guests — airport transfers, spa, guides, dining & more.">
        {!isSvc && <button className="btn btn-gold" onClick={() => setAdd({ bookingId: '', serviceId: services[0].id, schedule: `${TODAY} 10:00`, details: '' })}><Plus size={16} /> New Request</button>}
      </PageHead>
      <div className="grid g-4 mb-24">
        <StatCard icon="Inbox" label="Pending" value={serviceRequests.filter((r) => r.status === 'Pending').length} tone="amber" />
        <StatCard icon="Loader" label="In progress" value={serviceRequests.filter((r) => r.status === 'In Progress').length} tone="navy" />
        <StatCard icon="CheckCircle2" label="Completed" value={serviceRequests.filter((r) => r.status === 'Completed').length} tone="green" />
        <StatCard icon="IndianRupee" label="Service revenue" value={inr(serviceRequests.reduce((s, r) => s + r.charge, 0))} tone="gold" />
      </div>
      <div className="card">
        <div className="card-head">
          <Pills options={isSvc ? ['My tasks', 'Unassigned', 'All'] : ['All', 'Unassigned']} value={scope} onChange={setScope} />
          <SuggestInput className="search-md" placeholder="Booking ID, guest or room" value={find} onChange={setFind}
            items={serviceRequests.flatMap((r) => [{ text: r.bookingId, hint: r.guest }, { text: r.guest, hint: 'Guest' }, { text: r.room === '—' ? '' : String(r.room || ''), hint: `Room · ${r.guest}` }])} />
          <Pills options={['All', 'Pending', 'In Progress', 'Completed']} value={status} onChange={setStatus} />
        </div>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Request</th><th>Service</th><th>Guest / Booking</th><th>Schedule</th><th>Assigned to</th><th>Charge</th><th>Status</th><th className="right">Actions</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="booking-id small">{r.id}</td>
              <td><b>{getService(r.serviceId)?.name}</b>{r.details && r.details !== '—' && <div className="xs muted">{r.details}</div>}{r.extra && <div><Badge tone="b-purple" plain>Extra charge</Badge></div>}</td>
              <td>{r.guest}<div className="xs muted">{r.bookingId} · Room {r.room}</div></td>
              <td className="small">{r.schedule}</td>
              <td>
                {isSvc ? (r.assignedTo || <button className="btn btn-light btn-sm" onClick={() => act('SR_UPDATE', { id: r.id, patch: { assignedTo: user.name } }, user.name)}>Take task</button>) : (
                  <select className="select" style={{ padding: '6px 10px', width: 150, fontSize: 13 }} value={r.assignedTo} onChange={(e) => { act('SR_UPDATE', { id: r.id, patch: { assignedTo: e.target.value } }, user.name); toast(`${r.id} assigned to ${e.target.value}`); }}><option value="">Unassigned</option>{staff.map((s) => <option key={s.id}>{s.name}</option>)}</select>
                )}
              </td>
              <td>{inr(r.charge)}</td>
              <td><Badge>{r.status}</Badge></td>
              <td className="right" style={{ whiteSpace: 'nowrap' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setView(r)}>Details</button>
                {r.status === 'Pending' && <button className="btn btn-primary btn-sm" onClick={() => act('SR_UPDATE', { id: r.id, patch: { status: 'In Progress', assignedTo: r.assignedTo || (isSvc ? user.name : r.assignedTo) } }, user.name)}>Start</button>}
                {r.status === 'In Progress' && <button className="btn btn-success btn-sm" onClick={() => { act('SR_UPDATE', { id: r.id, patch: { status: 'Completed' } }, user.name); toast(`${r.id} completed`); }}>Complete</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>{!list.length && <Empty title="No service requests" />}</div>
        {pager}
      </div>

      <Modal open={!!view} onClose={() => setView(null)} title={`${view?.id} · ${getService(view?.serviceId)?.name}`} footer={view && <><button className="btn btn-light" onClick={() => { setCharge({ id: view.id, amount: '', note: '' }); setView(null); }}><IndianRupee size={15} /> Record extra charge</button><button className="btn btn-primary" onClick={() => setView(null)}>Close</button></>}>
        {view && (() => {
          const bk = bookings.find((b) => b.id === view.bookingId);
          return (
            <>
              {view.serviceId === 'airport' && <div className="notice gold mb-16"><Plane size={16} /> Airport pickup — meet guest at arrivals with a Royal Stay placard.</div>}
              <dl className="kv">
                <dt>Guest</dt><dd>{view.guest} · {bk?.guest.phone}</dd>
                <dt>Booking</dt><dd className="booking-id">{view.bookingId}</dd>
                <dt>Room</dt><dd>{view.room}</dd>
                <dt><Clock size={13} /> Schedule</dt><dd>{view.schedule}</dd>
                <dt><MapPin size={13} /> Details</dt><dd>{view.details}</dd>
                <dt>Stay</dt><dd>{bk && `${fmtShort(bk.checkIn)} → ${fmtShort(bk.checkOut)}`}</dd>
                <dt>Assigned</dt><dd>{view.assignedTo || 'Unassigned'}</dd>
                <dt>Status</dt><dd><Badge>{view.status}</Badge></dd>
              </dl>
            </>
          );
        })()}
      </Modal>
      <Modal open={!!charge} onClose={() => setCharge(null)} title="Record Additional Charge" footer={<><button className="btn btn-light" onClick={() => setCharge(null)}>Cancel</button><button className="btn btn-primary" onClick={() => {
        if (failed(setCharge, charge, {
          amount: rangeError(charge.amount, 1, 100000, 'Amount'),
          note: textError(charge.note, { min: 3, max: 200, what: 'Note' }),
        })) return;
        const r = serviceRequests.find((x) => x.id === charge.id);
        act('SR_ADD', { bookingId: r.bookingId, serviceId: r.serviceId, guest: r.guest, room: r.room, schedule: TODAY, details: charge.note || 'Additional charge', assignedTo: user.name, status: 'Completed', charge: Number(charge.amount), extra: true });
        toast('Charge added to guest folio — billed at check-out'); setCharge(null);
      }}>Add to Bill</button></>}>
        {charge && <div className="col gap-16"><Field label="Amount (₹) *" error={charge.err?.amount}><input className={cls('input', charge, 'amount')} inputMode="numeric" value={charge.amount} onChange={(e) => upd(setCharge, charge, 'amount', wholeNumber(e.target.value, 6))} /></Field><Field label="Note *" error={charge.err?.note} hint="What is this charge for?"><input className={cls('input', charge, 'note')} maxLength={200} value={charge.note} onChange={(e) => upd(setCharge, charge, 'note', e.target.value)} placeholder="e.g. Extra 40 km beyond package" /></Field></div>}
      </Modal>
      <Modal open={!!add} onClose={() => setAdd(null)} title="New Service Request" footer={<><button className="btn btn-light" onClick={() => setAdd(null)}>Cancel</button><button className="btn btn-primary" onClick={() => {
        const bk = bookings.find((b) => b.id === add.bookingId);
        if (failed(setAdd, add, {
          bookingId: bk ? '' : 'Choose an active booking',
          serviceId: getService(add.serviceId) ? '' : 'Choose a service',
          qty: rangeError(add.qty ?? 1, 1, 500, getService(add.serviceId)?.options?.find((x) => x.label === add.option)?.perKm ? 'Kilometres' : 'Quantity'),
          schedule: textError(add.schedule, { max: 80, what: 'Schedule' }),
          details: textError(add.details, { max: 500, what: 'Details' }),
        })) return;
        const s = getService(add.serviceId);
        const rate = s.options?.find((x) => x.label === add.option) || s.options?.[0];
        const qty = Math.max(1, Math.round(Number(add.qty) || 1));
        const details = [rate && `${rate.label} ${rate.perKm ? `${qty} km` : `× ${qty}`}`, add.details].filter(Boolean).join(' · ') || '—';
        act('SR_ADD', { bookingId: bk.id, serviceId: s.id, option: rate?.label || '', qty, guest: bk.guest.name, room: bk.roomNo || '—', schedule: add.schedule, details: API_MODE ? add.details : details, charge: (rate ? rate.price : servicePrice(s.id, bk.categoryId)) * qty, extra: true });
        toast('Service request created'); setAdd(null);
      }}>Create</button></>}>
        {add && <div className="form-grid">
          <Field label="Booking *" className="full" error={add.err?.bookingId}><select className={cls('select', add, 'bookingId')} value={add.bookingId} onChange={(e) => upd(setAdd, add, 'bookingId', e.target.value)}><option value="">Select active booking</option>{bookings.filter((b) => ['Confirmed', 'Checked-in'].includes(b.status)).map((b) => <option key={b.id} value={b.id}>{b.id} — {b.guest.name}</option>)}</select></Field>
          <Field label="Service *" error={add.err?.serviceId}><select className="select" value={add.serviceId} onChange={(e) => setAdd({ ...add, serviceId: e.target.value, option: '', qty: 1 })}>{services.map((s) => <option key={s.id} value={s.id}>{s.name}{s.options?.length ? '' : ` (${inr(s.price)})`}</option>)}</select></Field>
          {(() => {
            const s = services.find((x) => x.id === add.serviceId);
            const rate = s?.options?.find((x) => x.label === add.option) || s?.options?.[0];
            const qty = Math.max(1, Math.round(Number(add.qty) || 1));
            return (
              <>
                {rate && <Field label={s.id === 'cab' ? 'Distance' : 'Item'}><select className="select" value={rate.label} onChange={(e) => setAdd({ ...add, option: e.target.value, qty: 1 })}>{s.options.map((x) => <option key={x.label} value={x.label}>{x.label} ({inr(x.price)}{x.perKm ? ' per km' : ''})</option>)}</select></Field>}
                <Field label={rate?.perKm ? 'Kilometres *' : 'Quantity *'} error={add.err?.qty}><input className={cls('input', add, 'qty')} inputMode="numeric" value={add.qty ?? 1} onChange={(e) => upd(setAdd, add, 'qty', wholeNumber(e.target.value, 3))} /></Field>
                {s && <div className="notice gold full">Charge: <b>{inr((rate ? rate.price : s.price) * qty)}</b> (added to the guest's bill)</div>}
              </>
            );
          })()}
          <Field label="Schedule" error={add.err?.schedule} hint="e.g. Today 6 PM"><input className={cls('input', add, 'schedule')} maxLength={80} value={add.schedule} onChange={(e) => upd(setAdd, add, 'schedule', e.target.value)} /></Field>
          <Field label="Details" className="full" error={add.err?.details}><textarea className={cls('textarea', add, 'details')} maxLength={500} value={add.details} onChange={(e) => upd(setAdd, add, 'details', e.target.value)} /></Field>
        </div>}
      </Modal>
    </>
  );
}

/* ======================= Payments & billing ======================= */
export function Payments() {
  const { txns, bookings, serviceRequests, coupons, categories, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const canRefund = ['super_admin', 'admin', 'accounts'].includes(user.role);
  const [tab, setTab] = useState('txns');
  const [q, setQ] = useState('');
  const [collect, setCollect] = useState(null);
  const [refund, setRefund] = useState(null);
  const [inv, setInv] = useState(null);
  const [coupon, setCoupon] = useState(null);
  const canCoupon = ['super_admin', 'admin', 'accounts'].includes(user.role);
  // Every field can be edited, even the code. Bookings keep the coupon terms they were made with, so editing,
  // renaming or deleting a coupon never changes a guest's bill.
  const couponBody = (c, extra = {}) => ({
    code: c.code, type: c.type, value: Number(c.value), label: c.label || '', category: c.category || null,
    active: c.active !== false, showOnSite: c.showOnSite !== false, ...extra,
  });
  const saveCoupon = async (c) => {
    const code = c.code.trim().toUpperCase();
    const value = Number(c.value);
    if (failed(setCoupon, c, {
      code: !/^[A-Z0-9]{3,30}$/.test(code) ? '3–30 capital letters or numbers, no spaces'
        : coupons.some((x) => x.code === code && x.code !== c.original) ? `${code} already exists` : '',
      value: c.type === 'percent' ? rangeError(c.value, 1, 90, 'Percentage') : rangeError(c.value, 1, 100000, 'Amount'),
      label: textError(c.label, { max: 120, what: 'Description' }),
    })) return;
    const label = c.label.trim() || (c.type === 'percent' ? `${value}% off on room charges` : `Flat ₹${value.toLocaleString('en-IN')} off`);
    const ok = await act('SAVE_COUPON', couponBody({ ...c, code, label }, c.original ? { original: c.original } : {}), user.name);
    if (ok === false) return;
    toast(c.original ? (c.original !== code ? `${c.original} renamed to ${code}` : `${code} updated`) : `${code} created`);
    setCoupon(null);
  };

  const ask = useConfirm();
  const usesOf = (code) => bookings.filter((b) => b.coupon === code && !['Cancelled', 'Expired'].includes(b.status)).length;
  const editCoupon = ({ code, ...c }) => setCoupon({
    original: code, code, type: c.type, value: String(c.value), label: c.label || '', category: c.category || '',
    active: c.active !== false, showOnSite: c.showOnSite !== false, used: usesOf(code),
  });
  const deleteCoupon = ({ code, ...c }) => {
    const used = usesOf(code);
    return ask({
      tone: 'danger', title: `Delete coupon ${code}?`, confirmText: 'Delete coupon',
      details: (
        <div className="cfm-facts" style={{ marginTop: 0 }}>
          <span>{code}</span><span>{c.type === 'percent' ? `${c.value}% off` : `₹${Number(c.value).toLocaleString('en-IN')} off`}</span>
          <span>{used} booking{used === 1 ? '' : 's'}</span><span>{c.active === false ? 'Inactive' : 'Active'}</span>
        </div>
      ),
      message: used
        ? `New guests will no longer be able to use it. The ${used} booking(s) already made with it keep their discount.`
        : 'New guests will no longer be able to use it. This cannot be undone.',
      onConfirm: async () => {
        const ok = await act('DELETE_COUPON', { code }, user.name);
        if (ok !== false) toast(`${code} deleted`);
        return ok;
      },
    });
  };
  const toggleCoupon = async ({ code, ...c }) => {
    const on = c.active === false;
    const ok = await act('SAVE_COUPON', couponBody({ code, ...c }, { active: on }), user.name);
    if (ok !== false) toast(on ? `${code} is active — guests can use it now` : `${code} switched off`);
  };

  const paid = txns.filter((t) => t.type === 'Payment').reduce((s, t) => s + t.amount, 0);
  const refunded = txns.filter((t) => t.type === 'Refund').reduce((s, t) => s + t.amount, 0);
  const outstanding = bookings.filter((b) => !['Cancelled', 'Expired', 'Pending'].includes(b.status) && b.payment.paid < b.payment.total);
  const T = txns.filter((t) => (t.id + t.bookingId + t.guest).toLowerCase().includes(q.toLowerCase()));

  const [txnRows, txnPager] = usePaged(T);
  const [dueRows, duePager] = usePaged(outstanding);
  const [refundRows, refundPager] = usePaged(bookings.filter((b) => b.status === 'Cancelled' || b.payment.refunded));
  const [invRows, invPager] = usePaged(bookings.filter((b) => b.roomNo && b.status !== 'Cancelled'));

  const tabs = [{ value: 'txns', label: 'Transactions', count: txns.length }, { value: 'due', label: 'Outstanding', count: outstanding.length }, { value: 'refunds', label: 'Refunds' }, { value: 'invoices', label: 'Invoices' }, { value: 'coupons', label: 'Discounts & Coupons' }];

  return (
    <>
      <PageHead title="Payments & Billing" sub="Online gateway, cash / card / UPI collections, partial payments, refunds and invoices.">
        <button className="btn btn-light" onClick={() => exportCSV('transactions.csv', txns)}><Download size={16} /> Export</button>
      </PageHead>
      <div className="grid g-4 mb-24">
        <StatCard icon="Wallet" label="Total collected" value={inrShort(paid)} tone="green" />
        <StatCard icon="Hourglass" label="Outstanding balance" value={inr(outstanding.reduce((s, b) => s + b.payment.total - b.payment.paid, 0))} tone="amber" />
        <StatCard icon="RotateCcw" label="Refunded" value={inrShort(refunded)} tone="purple" />
        <StatCard icon="ShieldAlert" label="Pending verification" value={txns.filter((t) => t.status === 'Pending').length} tone="red" />
      </div>
      <div className="card">
        <div style={{ padding: '0 18px' }}><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>

        {tab === 'txns' && (
          <>
            <div className="card-head"><SuggestInput style={{ width: 300 }} placeholder="Txn ID, booking ID or guest" value={q} onChange={setQ}
              items={txns.flatMap((t) => [{ text: t.id, hint: t.guest }, { text: t.bookingId, hint: t.guest }, { text: t.guest, hint: 'Guest' }])} /></div>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Txn ID</th><th>Booking</th><th>Guest</th><th>Type</th><th>Method</th><th>Amount</th><th>Date</th><th>Status</th><th /></tr></thead>
              <tbody>{txnRows.map((t) => (
                <tr key={t.id}><td className="booking-id small">{t.id}</td><td className="small">{t.bookingId}</td><td>{t.guest}</td><td><Badge tone={t.type === 'Refund' ? 'b-purple' : 'b-blue'} plain>{t.type}</Badge></td><td>{t.method}</td>
                  <td className="bold" style={{ color: t.type === 'Refund' ? '#6d28d9' : 'var(--success)' }}>{t.type === 'Refund' ? '−' : '+'}{inr(t.amount)}</td><td className="small">{fmtDate(t.date)}</td><td><Badge>{t.status === 'Processed' ? 'Completed' : t.status}</Badge></td>
                  <td>{t.status === 'Pending' && canRefund && <button className="btn btn-success btn-sm" onClick={() => { act('VERIFY_TXN', { id: t.id }, user.name); toast(`${t.id} verified`); }}><ShieldCheck size={14} /> Verify</button>}</td></tr>
              ))}</tbody>
            </table></div>
            {txnPager}
          </>
        )}

        {tab === 'due' && (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Booking</th><th>Guest</th><th>Status</th><th>Total</th><th>Paid</th><th>Balance</th><th>Payment</th><th /></tr></thead>
            <tbody>{dueRows.map((b) => (
              <tr key={b.id}><td className="booking-id small">{b.id}</td><td>{b.guest.name}<div className="xs muted">{b.guest.phone}</div></td><td><Badge>{b.status}</Badge></td><td>{inr(b.payment.total)}</td><td>{inr(b.payment.paid)}</td><td className="bold error-t">{inr(b.payment.total - b.payment.paid)}</td><td><Badge>{payStatus(b.payment)}</Badge></td>
                <td className="right" style={{ whiteSpace: 'nowrap' }}><button className="btn btn-ghost btn-sm" onClick={() => { act('SEND_NOTIF', { bookingId: b.id, to: b.guest.name, event: 'Payment Reminder', channel: 'WhatsApp' }); toast('Payment reminder sent', 'info'); }}>Remind</button><button className="btn btn-primary btn-sm" onClick={() => setCollect({ b, amount: b.payment.total - b.payment.paid, method: 'UPI' })}>Collect</button></td></tr>
            ))}</tbody>
          </table>{!outstanding.length && <Empty title="No outstanding balances" />}{duePager}</div>
        )}

        {tab === 'refunds' && (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Booking</th><th>Guest</th><th>Status</th><th>Paid</th><th>Refunded</th><th /></tr></thead>
            <tbody>{refundRows.map((b) => (
              <tr key={b.id}><td className="booking-id small">{b.id}</td><td>{b.guest.name}</td><td><Badge>{b.status}</Badge></td><td>{inr(b.payment.paid)}</td><td style={{ color: '#6d28d9' }} className="bold">{inr(b.payment.refunded || 0)}</td>
                <td className="right">{canRefund && (b.payment.refunded || 0) < b.payment.paid && <button className="btn btn-light btn-sm" onClick={() => setRefund({ b, amount: b.payment.paid - (b.payment.refunded || 0), reason: '' })}><RotateCcw size={14} /> Process refund</button>}</td></tr>
            ))}</tbody>
          </table>{refundPager}</div>
        )}

        {tab === 'invoices' && (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Invoice</th><th>Booking</th><th>Guest</th><th>Room</th><th>Amount</th><th>Payment</th><th /></tr></thead>
            <tbody>{invRows.map((b) => (
              <tr key={b.id}><td className="booking-id small">INV-{b.id.slice(-4)}</td><td className="small">{b.id}</td><td>{b.guest.name}</td><td>{b.roomNo} · {getCategory(b.categoryId).name}</td><td>{inr(b.payment.total)}</td><td><Badge>{payStatus(b.payment)}</Badge></td>
                <td className="right"><button className="btn btn-light btn-sm" onClick={() => setInv(b)}><FileText size={14} /> {b.status === 'Checked-out' ? 'View' : 'Generate'}</button></td></tr>
            ))}</tbody>
          </table>{invPager}</div>
        )}

        {tab === 'coupons' && (
          <div className="card-body coupon-admin-grid">
            {coupons.map(({ code, ...c }) => (
              <div key={code} className={`coupon-admin ${c.active === false ? 'off' : ''}`}>
                <div className="coupon-admin-top">
                  <span className="coupon-admin-code"><Tag size={14} /> {code}</span>
                  <Badge>{c.active === false ? 'Inactive' : 'Active'}</Badge>
                </div>
                <div className="coupon-admin-value">{c.type === 'percent' ? `${c.value}% off` : `₹${Number(c.value).toLocaleString('en-IN')} off`}<span>{c.category ? ` · ${getCategory(c.category)?.name} only` : ' · All rooms'}</span></div>
                {c.label && <p className="small muted">{c.label}</p>}
                <div className="coupon-admin-meta xs muted">Used {usesOf(code)}× · {c.showOnSite === false ? 'Hidden from website' : 'Shown on website'}</div>
                {canCoupon && (
                  <div className="coupon-admin-actions">
                    <button className={`btn btn-sm ${c.active === false ? 'btn-success' : 'btn-light'}`} onClick={() => toggleCoupon({ code, ...c })}><Power size={14} /> {c.active === false ? 'Activate' : 'Deactivate'}</button>
                    <button className="btn btn-light btn-sm" onClick={() => editCoupon({ code, ...c })} aria-label={`Edit ${code}`}><Pencil size={14} /> Edit</button>
                    <button className="btn btn-ghost btn-sm" style={{ color: 'var(--error)' }} onClick={() => deleteCoupon({ code, ...c })} aria-label={`Delete ${code}`}><Trash2 size={14} /> Delete</button>
                  </div>
                )}
              </div>
            ))}
            {canCoupon && <button type="button" className="upload" onClick={() => setCoupon({ code: '', type: 'percent', value: '', label: '', category: '', active: true, showOnSite: true })}><Plus className="navy" /><div className="small bold mt-8">Create coupon</div></button>}
          </div>
        )}
      </div>

      <Modal open={!!collect} onClose={() => setCollect(null)} title={`Collect payment · ${collect?.b.id}`} footer={<><button className="btn btn-light" onClick={() => setCollect(null)}>Cancel</button><button className="btn btn-primary" onClick={() => {
        const bal = collect.b.payment.total - collect.b.payment.paid;
        if (failed(setCollect, collect, { amount: rangeError(collect.amount, 1, bal, 'Amount') })) return;
        act('ADD_PAYMENT', { id: collect.b.id, amount: Number(collect.amount), method: collect.method }, user.name); toast(`${inr(collect.amount)} recorded via ${collect.method}`); setCollect(null);
      }}>Record Payment</button></>}>
        {collect && <div className="col gap-16">
          <div className="notice">Balance due: <b>&nbsp;{inr(collect.b.payment.total - collect.b.payment.paid)}</b>&nbsp;· partial payments allowed</div>
          <Field label="Amount (₹) *" error={collect.err?.amount}><input className={cls('input', collect, 'amount')} inputMode="numeric" value={collect.amount} onChange={(e) => upd(setCollect, collect, 'amount', wholeNumber(e.target.value, 7))} /></Field>
          <Field label="Method"><Pills options={['Cash', 'Card', 'UPI', 'Online']} value={collect.method} onChange={(m) => setCollect({ ...collect, method: m })} /></Field>
        </div>}
      </Modal>
      <Modal open={!!refund} onClose={() => setRefund(null)} title={`Process refund · ${refund?.b.id}`} footer={<><button className="btn btn-light" onClick={() => setRefund(null)}>Cancel</button><button className="btn btn-danger" onClick={() => {
        const max = refund.b.payment.paid - (refund.b.payment.refunded || 0);
        if (failed(setRefund, refund, {
          amount: max < 1 ? 'Nothing left to refund on this booking' : rangeError(refund.amount, 1, max, 'Refund'),
          reason: textError(refund.reason, { min: 5, max: 300, what: 'Reason' }),
        })) return;
        act('REFUND', { id: refund.b.id, amount: Number(refund.amount) }, user.name); toast(`Refund of ${inr(refund.amount)} processed to ${refund.b.payment.method}`); setRefund(null);
      }}>Refund</button></>}>
        {refund && <div className="col gap-16">
          <Field label="Refund amount (₹) *" error={refund.err?.amount} hint={`Max refundable ${inr(refund.b.payment.paid - (refund.b.payment.refunded || 0))}`}><input className={cls('input', refund, 'amount')} inputMode="numeric" value={refund.amount} onChange={(e) => upd(setRefund, refund, 'amount', wholeNumber(e.target.value, 7))} /></Field>
          <Field label="Reason *" error={refund.err?.reason}><textarea className={cls('textarea', refund, 'reason')} maxLength={300} value={refund.reason} onChange={(e) => upd(setRefund, refund, 'reason', e.target.value)} /></Field>
        </div>}
      </Modal>
      <Modal open={!!coupon} onClose={() => setCoupon(null)} title={coupon?.original ? `Edit coupon ${coupon.original}` : 'Create coupon'} footer={<><button className="btn btn-light" onClick={() => setCoupon(null)}>Cancel</button><button className="btn btn-primary" onClick={() => saveCoupon(coupon)}>{coupon?.original ? 'Save changes' : 'Save coupon'}</button></>}>
        {coupon && (
          <div className="form-grid">
            {coupon.original && coupon.used > 0 && <div className="notice full small">Used by {coupon.used} booking(s). They keep the discount they booked with; your changes apply to new bookings only.</div>}
            <Field label="Code *" error={coupon.err?.code} hint={coupon.original && coupon.code !== coupon.original ? `Will be renamed from ${coupon.original}` : '3–30 letters or numbers'}>
              <input className={cls('input', coupon, 'code')} maxLength={30} value={coupon.code} onChange={(e) => upd(setCoupon, coupon, 'code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="e.g. FESTIVE15" />
            </Field>
            <Field label="Type">
              <select className="select" value={coupon.type} onChange={(e) => setCoupon({ ...coupon, type: e.target.value, err: { ...coupon.err, value: '' } })}>
                <option value="percent">Percentage</option><option value="flat">Flat amount (₹)</option>
              </select>
            </Field>
            <Field label={coupon.type === 'percent' ? 'Percentage off *' : 'Amount off (₹) *'} error={coupon.err?.value} hint={coupon.type === 'percent' ? '1–90' : '₹1 – ₹1,00,000'}>
              <input className={cls('input', coupon, 'value')} inputMode="numeric" value={coupon.value} onChange={(e) => upd(setCoupon, coupon, 'value', wholeNumber(e.target.value, coupon.type === 'percent' ? 2 : 6))} />
            </Field>
            <Field label="Room category">
              <select className="select" value={coupon.category} onChange={(e) => setCoupon({ ...coupon, category: e.target.value })}>
                <option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Description" className="full" error={coupon.err?.label} hint="Shown to guests, e.g. “15% off this festive season”">
              <input className={cls('input', coupon, 'label')} maxLength={120} value={coupon.label} onChange={(e) => upd(setCoupon, coupon, 'label', e.target.value)} placeholder="Optional" />
            </Field>
            <label className="check full"><input type="checkbox" checked={coupon.active !== false} onChange={(e) => setCoupon({ ...coupon, active: e.target.checked })} /> Active (guests can use this code)</label>
            <label className="check full"><input type="checkbox" checked={coupon.showOnSite !== false} onChange={(e) => setCoupon({ ...coupon, showOnSite: e.target.checked })} /> Show on the website (home-page offer slider and the booking page)</label>
          </div>
        )}
      </Modal>
      <Modal open={!!inv} onClose={() => setInv(null)} title="Invoice" size="lg" footer={<><button className="btn btn-light" onClick={() => window.print()}><Printer size={15} /> Print / Download</button><button className="btn btn-primary" onClick={() => setInv(null)}>Close</button></>}>
        {inv && <Invoice bk={inv} extras={serviceRequests.filter((r) => r.bookingId === inv.id && r.extra).reduce((s, r) => s + r.charge, 0)} />}
      </Modal>
    </>
  );
}
