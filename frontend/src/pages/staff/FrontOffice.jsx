import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, LogIn, LogOut, Eye, Pencil, XCircle, FileText, ShieldCheck, ShieldX, Printer, CheckCircle2, BedDouble, Plus, UserPlus, Download, FileImage, History } from 'lucide-react';
import { PageHead, StatCard, Badge, Modal, Field, Empty, Qty, Tabs, useToast, usePaged, exportCSV } from '../../components/ui';
import { RoomBoard } from '../admin/RoomsAdmin';
import { BookingDetailBody, refundPct } from '../public/Account';
import { KycUpload, AdditionalGuests } from '../public/Booking';
import { useHotel } from '../../utils/hotel';
import RatePicker, { setRateLine } from '../../components/RatePicker';
import SendConfirmation from '../../components/SendConfirmation';
import RoomPicker from './RoomPicker';
import CheckoutAlerts from '../../components/CheckoutAlerts';
import PaymentSuccess from '../../components/PaymentSuccess';
import AgeInput from '../../components/AgeInput';
import { digits, letters, idError, guestErrors, extraGuestErrors, wholeNumber, rangeError, firstErrors } from '../../utils/validate';
import SuggestInput, { bookingSuggestions } from '../../components/SuggestInput';
import { useStore } from '../../context/HotelStore';
import { useAuth } from '../../context/AuthContext';
import { API_MODE, openFile } from '../../api/client';
import { inr, fmtDate, fmtShort, bookedShort, nights, calcBill, getCategory, servicePrice, serviceLabel, priceFrom, payStatus, stayGaps, stayEnded, arrivesLater, canCheckInNow, TODAY, TODAY_LABEL, addDays, roomFits, EXTRA_CHILDREN, guestLimits } from '../../utils/helpers';
import ExtraBed from '../../components/ExtraBed';
import { normalizeServiceLines, ruleLimits, singleChoice, autoQtyText } from '../../utils/serviceRules';

/* ======================= Reception dashboard ======================= */
export function Reception() {
  const { bookings, rooms, categories } = useStore();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const arrivals = bookings.filter((b) => b.checkIn === TODAY && !['Cancelled', 'Expired', 'Pending'].includes(b.status));
  const departures = bookings.filter((b) => b.checkOut === TODAY && ['Checked-in', 'Checked-out'].includes(b.status));
  const inHouse = bookings.filter((b) => b.status === 'Checked-in');
  const upcoming = bookings.filter((b) => b.checkIn > TODAY && b.status === 'Confirmed').sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const pendingPay = bookings.filter((b) => !['Cancelled', 'Expired', 'Pending'].includes(b.status) && b.payment.paid < b.payment.total);

  return (
    <>
      <div className="desk-watermark" aria-hidden="true" />
      <PageHead title="Reception Desk" sub={`Today's arrivals, departures and live room status — ${TODAY_LABEL}`}>
        <form onSubmit={(e) => { e.preventDefault(); nav(`/app/check-in?id=${q.trim()}`); }}><SuggestInput style={{ width: 260 }} placeholder="Booking ID → Check-in" value={q} onChange={setQ}
          items={bookings.filter(canCheckInNow).flatMap((b) => [{ text: b.id, hint: b.guest.name }])} onPick={(it) => nav(`/app/check-in?id=${it.text}`)} /></form>
        <Link to="/app/walk-in" className="btn btn-gold"><UserPlus size={16} /> Walk-in Booking</Link>
      </PageHead>
      <CheckoutAlerts />
      <div className="grid g-4 mb-24">
        <StatCard icon="PlaneLanding" label="Today's Arrivals" value={arrivals.length} tone="navy" />
        <StatCard icon="PlaneTakeoff" label="Today's Departures" value={departures.length} tone="gold" />
        <StatCard icon="KeyRound" label="Occupied / In-house" value={inHouse.length} tone="purple" />
        <StatCard icon="DoorOpen" label="Available Rooms" value={rooms.filter((r) => r.status === 'Available').length} tone="green" />
        <StatCard icon="Clock" label="Pending Check-ins" value={arrivals.filter((b) => b.status === 'Confirmed').length} tone="amber" />
        <StatCard icon="LogOut" label="Pending Check-outs" value={departures.filter((b) => b.status === 'Checked-in').length} tone="red" />
        <StatCard icon="Wallet" label="Pending Payments" value={pendingPay.length} tone="amber" />
        <StatCard icon="Footprints" label="Walk-ins (last 7 days)" value={bookings.filter((b) => b.channel === 'Walk-in' && b.createdAt >= addDays(TODAY, -7)).length} tone="navy" />
      </div>

      <div className="grid g-2 mb-24">
        <div className="card">
          <div className="card-head"><h3>Arrivals today</h3><Badge tone="b-blue">{arrivals.length}</Badge></div>
          <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {!arrivals.length && <Empty title="No arrivals today" />}
            {arrivals.map((b) => (
              <div key={b.id} className="list-item">
                <div style={{ flex: 1 }}><b>{b.guest.name}</b> <Badge>{b.channel}</Badge><div className="xs muted"><span className="booking-id">{b.id}</span> · {getCategory(b.categoryId).name} · {nights(b.checkIn, b.checkOut)}N · KYC <Badge>{b.kyc.status}</Badge></div><div className="xs muted">Booked {bookedShort(b)}{b.roomNo ? <> · Room <b>{b.roomNo}</b></> : ''}</div></div>
                {b.status === 'Confirmed' ? <Link to={`/app/check-in?id=${b.id}`} className="btn btn-primary btn-sm"><LogIn size={14} /> Check-in</Link> : <Badge>{b.status}</Badge>}
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h3>Departures today</h3><Badge tone="b-gold">{departures.length}</Badge></div>
          <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {!departures.length && <Empty title="No departures today" />}
            {departures.map((b) => (
              <div key={b.id} className="list-item">
                <div style={{ flex: 1 }}><b>{b.guest.name}</b> · Room <b>{b.roomNo}</b><div className="xs muted"><span className="booking-id">{b.id}</span> · Balance {inr(Math.max(0, b.payment.total - b.payment.paid))}</div></div>
                {b.status === 'Checked-in' ? <Link to={`/app/check-out?id=${b.id}`} className="btn btn-gold btn-sm"><LogOut size={14} /> Check-out</Link> : <Badge>{b.status}</Badge>}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="split mb-24" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(300px,1fr)' }}>
        <div className="card"><div className="card-head"><h3>Live room status</h3><Link to="/app/housekeeping" className="btn btn-ghost btn-sm">Housekeeping →</Link></div><div className="card-body"><RoomBoard rooms={rooms} categories={categories} /></div></div>
        <div className="col gap-24">
          <div className="card">
            <div className="card-head"><h3>Upcoming reservations</h3></div>
            <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {upcoming.slice(0, 5).map((b) => (
                <div key={b.id} className="list-item small"><div style={{ flex: 1 }}><b>{b.guest.name}</b><div className="xs muted">{b.id} · {getCategory(b.categoryId).name} · booked {bookedShort(b)}</div></div><Badge tone="b-blue" plain>{fmtShort(b.checkIn)}</Badge></div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card-head"><h3>In-house guests</h3></div>
            <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {inHouse.map((b) => (
                <div key={b.id} className="list-item small"><div className="avatar sm navy">{b.roomNo}</div><div style={{ flex: 1 }}><b>{b.guest.name}</b><div className="xs muted">until {fmtShort(b.checkOut)}</div></div><Badge>{payStatus(b.payment)}</Badge></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const viewKyc = (bk, toast) => (API_MODE && bk.kyc.hasFile
  ? openFile(`/bookings/${bk.id}/kyc/file`).catch((e) => toast(e.message, 'error'))
  : toast(API_MODE ? 'No document has been uploaded for this booking' : 'Document preview is available with the backend', 'info'));

/* ======================= Central booking management ======================= */
export function Bookings() {
  const { bookings, categories, availableCount, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [sp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  useEffect(() => { setQ(sp.get('q') || ''); }, [sp]);
  const [status, setStatus] = useState('All');
  const [channel, setChannel] = useState('All');
  const [dateType, setDateType] = useState('stay');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [view, setView] = useState(null);
  const [edit, setEdit] = useState(null);
  const [cancel, setCancel] = useState(null);
  const readOnly = user.role === 'accounts';

  const list = useMemo(() => bookings.filter((b) => {
    const t = q.toLowerCase();
    if (t && ![b.id, b.guest.name, b.guest.email, b.guest.phone].some((v) => v.toLowerCase().includes(t))) return false;
    if (status !== 'All' && b.status !== status) return false;
    if (channel !== 'All' && b.channel !== channel) return false;
    const d = dateType === 'stay' ? b.checkIn : b.createdAt;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  }), [bookings, q, status, channel, dateType, from, to]);

  const [rows, pager] = usePaged(list);
  const counts = ['All', 'Confirmed', 'Checked-in', 'Checked-out', 'Cancelled'].map((s) => ({ value: s, label: s, count: s === 'All' ? bookings.length : bookings.filter((b) => b.status === s).length }));

  const saveEdit = () => {
    const n = edit.checkIn && edit.checkOut ? nights(edit.checkIn, edit.checkOut) : 0;
    const cat = getCategory(edit.categoryId);
    const adults = Number(edit.adults), children = Number(edit.children);
    const err = firstErrors({
      checkIn: !edit.checkIn ? 'Choose the check-in date' : edit.checkIn < TODAY ? 'Check-in cannot be in the past' : '',
      checkOut: !edit.checkOut ? 'Choose the check-out date' : n < 1 ? 'Check-out must be after check-in' : n > 30 ? 'Maximum stay is 30 nights' : '',
      adults: rangeError(edit.adults, 1, 10, 'Adults'),
      children: rangeError(edit.children, 0, 10, 'Children'),
    });
    if (!err.adults && !err.children && cat && !roomFits(cat, adults, children)) err.categoryId = `${cat.name} allows ${cat.adults} adults and ${cat.children + EXTRA_CHILDREN} children`;
    else if (!err.checkIn && !err.checkOut && availableCount(edit.categoryId, edit.checkIn, edit.checkOut, edit.id) < 1) err.categoryId = 'No room of this type is free for these dates';
    setEdit({ ...edit, err });
    if (Object.keys(err).length) return;
    const bill = calcBill({ ...edit, services: edit.services, coupon: edit.coupon });
    act('UPDATE_BOOKING', { id: edit.id, patch: { checkIn: edit.checkIn, checkOut: edit.checkOut, categoryId: edit.categoryId, adults: Number(edit.adults), children: Number(edit.children), payment: { ...edit.payment, total: bill.total } } }, user.name);
    toast(`${edit.id} modified — new total ${inr(bill.total)}`);
    setEdit(null);
  };
  const doCancel = () => {
    const amt = Math.round((cancel.payment.paid * refundPct(cancel.checkIn)) / 100);
    act('CANCEL_BOOKING', { id: cancel.id, refund: amt }, user.name);
    toast(`${cancel.id} cancelled · refund ${inr(amt)}`);
    setCancel(null);
  };

  return (
    <>
      <PageHead title="Booking Management" sub="All online and offline reservations in one place.">
        <button className="btn btn-light" onClick={() => exportCSV('bookings.csv', list.map((b) => ({ id: b.id, guest: b.guest.name, phone: b.guest.phone, category: getCategory(b.categoryId)?.name, room: b.roomNo, checkIn: b.checkIn, checkOut: b.checkOut, channel: b.channel, status: b.status, total: b.payment.total, paid: b.payment.paid })))}><Download size={16} /> Export</button>
        {!readOnly && <Link to="/app/walk-in" className="btn btn-gold"><Plus size={16} /> New Booking</Link>}
      </PageHead>
      <div className="card">
        <div style={{ padding: '0 18px' }}><Tabs tabs={counts} value={status} onChange={setStatus} /></div>
        <div className="card-head" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="row wrap" style={{ flex: 1 }}>
            <SuggestInput style={{ width: 300 }} placeholder="Booking ID, name, email or mobile" value={q} onChange={setQ} items={bookingSuggestions(bookings, { email: true })} />
            <select className="select" style={{ width: 140 }} value={channel} onChange={(e) => setChannel(e.target.value)}><option>All</option><option>Online</option><option>Walk-in</option></select>
            <select className="select" style={{ width: 150 }} value={dateType} onChange={(e) => setDateType(e.target.value)}><option value="stay">Stay date</option><option value="booking">Booking date</option></select>
            <input type="date" className="input" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} />
            <input type="date" className="input" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} />
            {(q || from || to || channel !== 'All') && <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setFrom(''); setTo(''); setChannel('All'); }}>Clear</button>}
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Booking ID</th><th>Guest</th><th>Room</th><th>Stay</th><th>Channel</th><th>KYC</th><th>Amount</th><th>Payment</th><th>Status</th><th className="right">Actions</th></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td><span className="booking-id">{b.id}</span><div className="xs muted">Booked {bookedShort(b)}</div></td>
                  <td><b>{b.guest.name}</b><div className="xs muted">{b.guest.phone}</div></td>
                  <td>{getCategory(b.categoryId)?.name}<div className="xs muted">{b.roomNo ? `Room ${b.roomNo}` : 'Not assigned'}</div></td>
                  <td className="small">{fmtShort(b.checkIn)} → {fmtShort(b.checkOut)}<div className="xs muted">{nights(b.checkIn, b.checkOut)} night(s)</div></td>
                  <td><Badge>{b.channel}</Badge></td>
                  <td><Badge>{b.kyc.status}</Badge></td>
                  <td><b>{inr(b.payment.total)}</b><div className="xs muted">Paid {inr(b.payment.paid)}</div></td>
                  <td><Badge>{payStatus(b.payment)}</Badge></td>
                  <td>{stayEnded(b) ? <><Badge tone="b-red">Not arrived</Badge><div className="xs muted">Stay ended {fmtShort(b.checkOut)}</div></> : <Badge>{b.status}</Badge>}</td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-icon" title="View" onClick={() => setView(b)}><Eye size={16} /></button>
                    {!readOnly && b.status === 'Confirmed' && <>
                      <button className="btn btn-ghost btn-icon" title="Modify" onClick={() => setEdit({ ...b })}><Pencil size={16} /></button>
                      <button className="btn btn-ghost btn-icon" title="Cancel" onClick={() => setCancel(b)}><XCircle size={16} color="var(--error)" /></button>
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <Empty icon="SearchX" title="No bookings match your filters" />}
        </div>
        {pager}
      </div>

      <Modal open={!!view} onClose={() => setView(null)} title="Reservation Details" size="lg" footer={view && <>
        {!readOnly && view.kyc.status !== 'Verified' && view.status !== 'Cancelled' && <button className="btn btn-success" onClick={() => { act('VERIFY_KYC', { id: view.id, status: 'Verified' }, user.name); setView({ ...view, kyc: { ...view.kyc, status: 'Verified' } }); toast('KYC verified'); }}><ShieldCheck size={15} /> Verify KYC</button>}
        {!readOnly && canCheckInNow(view) && <Link to={`/app/check-in?id=${view.id}`} className="btn btn-primary"><LogIn size={15} /> Check-in</Link>}
        {!readOnly && arrivesLater(view) && <span className="small muted" style={{ marginRight: 'auto' }}>Check-in opens on the arrival date, {fmtShort(view.checkIn)}.</span>}
        {!readOnly && stayEnded(view) && <button className="btn btn-danger" onClick={() => { setCancel(view); setView(null); }}><XCircle size={15} /> Cancel booking</button>}
        <button className="btn btn-light" onClick={() => setView(null)}>Close</button>
      </>}>
        {view && <>
          <BookingDetailBody bk={view} />
          <h4 className="mt-24 mb-8">KYC Document</h4>
          <div className="card row" style={{ padding: 14, boxShadow: 'none' }}>
            <div className="si si-navy" style={{ width: 52, height: 52, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FileImage size={24} /></div>
            <div style={{ flex: 1 }}><b>{view.kyc.type}</b> · {view.kyc.number}<div className="xs muted">{view.kyc.file} · visible to authorised staff only</div></div>
            <Badge>{view.kyc.status}</Badge>
            {!readOnly && <button className="btn btn-ghost btn-sm" onClick={() => viewKyc(view, toast)}><Eye size={14} /> View</button>}
          </div>
        </>}
      </Modal>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Modify ${edit?.id}`} footer={<><button className="btn btn-light" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={saveEdit}>Save Changes</button></>}>
        {edit && (
          <div className="form-grid">
            <Field label="Check-in *" error={edit.err?.checkIn}><input type="date" className={`input ${edit.err?.checkIn ? 'invalid' : ''}`} min={TODAY} max={addDays(TODAY, 365)} value={edit.checkIn} onChange={(e) => setEdit({ ...edit, checkIn: e.target.value, err: { ...edit.err, checkIn: '', categoryId: '' } })} /></Field>
            <Field label="Check-out *" error={edit.err?.checkOut}><input type="date" className={`input ${edit.err?.checkOut ? 'invalid' : ''}`} min={edit.checkIn ? addDays(edit.checkIn, 1) : TODAY} max={edit.checkIn ? addDays(edit.checkIn, 30) : undefined} value={edit.checkOut} onChange={(e) => setEdit({ ...edit, checkOut: e.target.value, err: { ...edit.err, checkOut: '', categoryId: '' } })} /></Field>
            <Field label="Room Category *" className="full" error={edit.err?.categoryId}><select className={`select ${edit.err?.categoryId ? 'invalid' : ''}`} value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value, err: { ...edit.err, categoryId: '' } })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name} — {availableCount(c.id, edit.checkIn, edit.checkOut, edit.id)} available</option>)}</select></Field>
            <Field label="Adults *" error={edit.err?.adults}><input className={`input ${edit.err?.adults ? 'invalid' : ''}`} inputMode="numeric" value={edit.adults} onChange={(e) => setEdit({ ...edit, adults: wholeNumber(e.target.value, 2), err: { ...edit.err, adults: '', categoryId: '' } })} /></Field>
            <Field label="Children *" error={edit.err?.children}><input className={`input ${edit.err?.children ? 'invalid' : ''}`} inputMode="numeric" value={edit.children} onChange={(e) => setEdit({ ...edit, children: wholeNumber(e.target.value, 2), err: { ...edit.err, children: '', categoryId: '' } })} /></Field>
            {edit.checkIn && edit.checkOut && edit.checkOut > edit.checkIn && <div className="notice full small">Revised total: <b>&nbsp;{inr(calcBill({ ...edit }).total)}</b></div>}
          </div>
        )}
      </Modal>

      <Modal open={!!cancel} onClose={() => setCancel(null)} title="Cancel Reservation" footer={<><button className="btn btn-light" onClick={() => setCancel(null)}>Back</button><button className="btn btn-danger" onClick={doCancel}>Cancel Booking</button></>}>
        {cancel && <><p>Cancel <b className="booking-id">{cancel.id}</b> for {cancel.guest.name}?</p><div className="notice gold mt-16">Policy refund: {refundPct(cancel.checkIn)}% = <b>&nbsp;{inr((cancel.payment.paid * refundPct(cancel.checkIn)) / 100)}</b></div></>}
      </Modal>
    </>
  );
}

/* ======================= Walk-in booking ======================= */
/** Why a room type is full for these dates, and the next dates of the same length that can be booked. */
function FullHint({ id, checkIn, checkOut, availableCount, onUse }) {
  const { full, next } = stayGaps(availableCount, id, checkIn, checkOut);
  return (
    <div className="xs mt-8">
      <div className="err">{full.length ? `Booked on ${full.map(fmtShort).join(', ')}` : 'No single room is free for the whole stay'}</div>
      {next && <button type="button" className="btn btn-light btn-sm mt-8" onClick={(e) => { e.stopPropagation(); onUse(next); }}>Next free: {fmtShort(next.in)} → {fmtShort(next.out)} · use</button>}
    </div>
  );
}

export function WalkIn() {
  const store = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState({
    in: TODAY, out: addDays(TODAY, 1), adults: 2, children: 0, categoryId: '', roomNo: '',
    guest: { name: '', phone: '', email: '', gender: 'Male', age: '', address: '' },
    additionalGuests: [], kyc: { type: 'Aadhaar Card', number: '', file: '' }, services: [], discount: 0, method: 'Cash', payType: 'Full', advance: 0,
  });
  const [e, setE] = useState({});
  const [done, setDone] = useState(null);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  // add-ons follow the rules for these guests and dates (meal plan = every guest × night, guide ≤ days of stay…)
  const stay = { guests: f.adults + f.children, nights: nights(f.in, f.out) };
  useEffect(() => {
    const fixed = normalizeServiceLines(f.services, store.services, stay);
    if (fixed !== f.services) set({ services: fixed });
  }, [f.adults, f.children, f.in, f.out, f.services, store.services]); // eslint-disable-line react-hooks/exhaustive-deps
  const bill = calcBill({ categoryId: f.categoryId, checkIn: f.in, checkOut: f.out, services: f.services, extraDiscount: f.discount });
  // the side panel shows the room boxes until a room is chosen (or put off to check-in), then the bill
  const [later, setLater] = useState(false);
  const picked = !!f.categoryId && (!!f.roomNo || later);
  const collect = f.payType === 'Full' ? bill.total : Number(f.advance) || 0;
  // returning guest: most recent earlier booking on the same mobile number
  const previous = /^\d{10}$/.test(f.guest.phone) ? store.bookings.filter((b) => b.guest.phone === f.guest.phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];
  const withDoc = previous.find((b) => b.kyc.status !== 'Rejected' && (API_MODE ? b.kyc.hasFile : b.kyc.file));
  const useStored = () => {
    const g = previous[0].guest;
    set({
      guest: { name: g.name, phone: g.phone, email: g.email || '', gender: g.gender || 'Male', age: g.age || '', address: g.address || '' },
      ...(withDoc && { kyc: { type: withDoc.kyc.type, number: withDoc.kyc.number, file: `On file (${withDoc.id})`, reuseFrom: withDoc.id } }),
    });
  };

  const [saving, setSaving] = useState(false);
  const [paid, setPaid] = useState(null); // money-received pop-up
  const submit = async () => {
    const er = {};
    if (nights(f.in, f.out) < 1) er.dates = 'Invalid dates';
    if (!f.categoryId) er.cat = 'Select a category';
    else if (store.availableCount(f.categoryId, f.in, f.out) < 1) er.cat = 'No availability';
    else {
      const c = getCategory(f.categoryId);
      if (!roomFits(c, f.adults, f.children)) er.cat = `${c.name} allows ${c.adults} adults and ${c.children + EXTRA_CHILDREN} children`;
    }
    Object.assign(er, guestErrors(f.guest), extraGuestErrors(f.additionalGuests, f.adults, f.children));
    if (f.kyc.reuseFrom && !previous.some((b) => b.id === f.kyc.reuseFrom)) er.kyc = { file: 'The stored document belongs to another mobile number' };
    // a stored ID was checked when it was first taken
    const badId = f.kyc.reuseFrom ? '' : idError(f.kyc.type, f.kyc.number);
    if (!er.kyc && (badId || !f.kyc.file)) er.kyc = { ...(badId && { number: badId }), ...(!f.kyc.file && { file: 'Upload / scan the ID' }) };
    if (f.discount > bill.room * 0.25) er.discount = 'Discount above 25% needs manager approval';
    if (f.payType === 'Advance' && (collect <= 0 || collect > bill.total)) er.advance = 'Enter a valid advance amount';
    setE(er);
    if (Object.keys(er).length) return toast({ type: 'warning', title: 'Check the form', message: 'Please fix the fields marked in red.' });
    setSaving(true);
    try {
      const id = await store.createBooking({
        guest: { ...f.guest, email: f.guest.email || '', age: Number(f.guest.age) || null }, categoryId: f.categoryId, roomNo: f.roomNo || null,
        checkIn: f.in, checkOut: f.out, adults: f.adults, children: f.children, channel: 'Walk-in', services: f.services, additionalGuests: f.additionalGuests, extraDiscount: f.discount,
        kyc: { ...f.kyc, status: 'Verified' }, payment: { total: bill.total, paid: collect, method: f.method },
      }, user.name);
      // the receipt keeps the figures as they were when the money was taken
      const receipt = { id, collect, method: f.method, balance: bill.total - collect, name: f.guest.name, checkIn: f.in };
      setDone(receipt);
      if (collect > 0) {
        setPaid(receipt);
        toast({ title: `${f.method} received`, message: `${inr(collect)} received from ${f.guest.name} for ${id}${receipt.balance > 0 ? ` · balance ${inr(receipt.balance)}` : ''}`, duration: 10000 });
      }
    } catch (err) { toast(err.message, 'error'); } finally { setSaving(false); }
  };

  return (
    <>
      <PageHead title="Walk-in / Offline Booking" sub="Uses the same booking engine & inventory as the website — availability updates everywhere instantly." />
      <div className="split" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(330px, 1fr)' }}>
        <div className="col gap-24">
          <div className="card"><div className="card-head"><h3>1. Stay & room</h3></div><div className="card-body">
            <div className="form-grid">
              <Field label="Check-in" error={e.dates}><input type="date" className="input" min={TODAY} value={f.in} onChange={(ev) => { setLater(false); set({ in: ev.target.value, roomNo: '' }); }} /></Field>
              <Field label="Check-out"><input type="date" className="input" min={addDays(f.in, 1)} value={f.out} onChange={(ev) => { setLater(false); set({ out: ev.target.value, roomNo: '' }); }} /></Field>
              <Field label="Adults" hint={`Max ${guestLimits(store.categories).adults} per room`}><div><Qty value={f.adults} min={1} max={guestLimits(store.categories).adults} onChange={(v) => set({ adults: v })} /></div></Field>
              <Field label="Children" hint={`Max ${guestLimits(store.categories).children} per room`}><div><Qty value={f.children} max={guestLimits(store.categories).children} onChange={(v) => set({ children: v })} /></div></Field>
            </div>
            <div className="grid g-2 mt-16" style={{ gap: 10 }}>
              {store.categories.map((c) => {
                const a = store.availableCount(c.id, f.in, f.out);
                return (
                  <div key={c.id} className={`option ${f.categoryId === c.id ? 'selected' : ''}`} style={!a ? { cursor: 'default' } : undefined} onClick={() => { if (!a) return; setLater(false); set({ categoryId: c.id, roomNo: '' }); }}>
                    <div className="row between"><b className="navy">{c.name}</b><Badge tone={a ? 'b-green' : 'b-red'}>{a ? `${a} free` : 'Full'}</Badge></div>
                    <div className="small">{inr(c.rate)} / night · max {c.adults}A {c.children}C</div>
                    {!a && nights(f.in, f.out) > 0 && <FullHint id={c.id} checkIn={f.in} checkOut={f.out} availableCount={store.availableCount}
                      onUse={(d) => { setLater(false); set({ in: d.in, out: d.out, categoryId: c.id, roomNo: '' }); }} />}
                  </div>
                );
              })}
            </div>
            {e.cat && <div className="err mt-8">{e.cat}</div>}
            <ExtraBed cat={f.categoryId ? getCategory(f.categoryId) : null} children={f.children} nights={nights(f.in, f.out)} date={f.in} services={f.services} onChange={(services) => set({ services })} />
          </div></div>

          <div className="card"><div className="card-head"><h3>2. Guest details & KYC</h3></div><div className="card-body">
            <div className="form-grid mb-16">
              <Field label="Full Name *" error={e.name}><input className="input" value={f.guest.name} onChange={(ev) => set({ guest: { ...f.guest, name: letters(ev.target.value) } })} /></Field>
              <Field label="Mobile *" error={e.phone}><input className="input" inputMode="numeric" value={f.guest.phone} onChange={(ev) => set({ guest: { ...f.guest, phone: digits(ev.target.value, 10) } })} /></Field>
              <Field label="Email" error={e.email}><input className="input" inputMode="email" value={f.guest.email} onChange={(ev) => set({ guest: { ...f.guest, email: ev.target.value.trim() } })} /></Field>
              <Field label="Age * / Gender"><div className="row" style={{ alignItems: 'flex-start' }}><AgeInput style={{ width: 130 }} value={f.guest.age} error={e.age} onChange={(age) => set({ guest: { ...f.guest, age } })} /><select className="select" value={f.guest.gender} onChange={(ev) => set({ guest: { ...f.guest, gender: ev.target.value } })}><option>Male</option><option>Female</option><option>Other</option></select></div></Field>
              <Field label="Address *" className="full" error={e.address}><input className="input" value={f.guest.address} onChange={(ev) => set({ guest: { ...f.guest, address: ev.target.value } })} /></Field>
            </div>
            {previous.length > 0 && !f.kyc.reuseFrom && (
              <div className="notice gold mb-16"><History size={15} /> Returning guest: <b>{previous[0].guest.name}</b>, {previous.length} earlier booking(s).
                <button type="button" className="btn btn-light btn-sm" onClick={useStored}>Use saved details{withDoc ? ' & ID' : ''}</button></div>
            )}
            <KycUpload kyc={f.kyc} onChange={(kyc) => set({ kyc: { ...kyc, reuseFrom: kyc.fileObj ? undefined : kyc.reuseFrom } })} error={e.kyc} />
            <div className="row between mt-24 mb-8">
              <h4>Additional guests</h4>
              <button type="button" className="btn btn-ghost btn-sm" disabled={f.additionalGuests.length >= f.adults + f.children - 1} onClick={() => set({ additionalGuests: [...f.additionalGuests, { name: '', age: '', gender: 'Male', contact: '', address: '' }] })}><Plus size={14} /> Add guest</button>
            </div>
            <AdditionalGuests list={f.additionalGuests} errors={e} onChange={(additionalGuests) => set({ additionalGuests })} />
            {e.party && <div className="err mt-8">{e.party}</div>}
          </div></div>

          <div className="card"><div className="card-head"><h3>3. Additional services</h3></div><div className="card-body">
            <div className="grid g-2" style={{ gap: 10 }}>
              {store.services.filter((s) => s.available).map((s) => {
                const sel = f.services.find((x) => x.id === s.id);
                return (
                  <div key={s.id} className={`option ${sel ? 'selected' : ''}`} style={{ padding: 12 }}>
                    <div className="row between">
                      <label className="check small"><input type="checkbox" checked={!!sel} onChange={() => set({ services: sel ? f.services.filter((x) => x.id !== s.id) : normalizeServiceLines([...f.services, { id: s.id, qty: ruleLimits(s, stay).fixed || (ruleLimits(s, stay).rule === 'per_person' ? f.adults + f.children : 1), option: s.options?.[0]?.label || '', date: f.in, time: '10:00' }], store.services, stay) })} /> <b>{s.name}</b></label>
                      <span className="small">{s.options?.length ? `from ${inr(priceFrom(s).amount)}` : inr(servicePrice(s.id, f.categoryId))}</span>
                    </div>
                    {sel && (
                      <div className="row wrap gap-8 mt-8">
                        {(!s.options?.length || singleChoice(s)) && (ruleLimits(s, stay).fixed
                          ? <span className="xs muted">× {autoQtyText(s, stay)}</span>
                          : ruleLimits(s, stay).rule !== 'once' && <Qty value={sel.qty} min={1} max={ruleLimits(s, stay).max} onChange={(v) => set({ services: f.services.map((x) => (x.id === s.id ? { ...x, qty: v } : x)) })} />)}
                        <input type="date" className="input input-sm" min={f.in} max={f.out} value={sel.date} onChange={(ev) => set({ services: f.services.map((x) => (x.id === s.id ? { ...x, date: ev.target.value } : x)) })} aria-label={`${s.name} date`} />
                        <input type="time" className="input input-sm" value={sel.time || ''} onChange={(ev) => set({ services: f.services.map((x) => (x.id === s.id ? { ...x, time: ev.target.value } : x)) })} aria-label={`${s.name} time`} />
                      </div>
                    )}
                    {sel && s.options?.length > 0 && (
                      <RatePicker service={s} ctx={stay} lines={f.services.filter((x) => x.id === s.id)} onSet={(option, qty, only) => set({ services: setRateLine(f.services, s.id, option, qty, { date: f.in, time: '10:00' }, only) })} />
                    )}
                  </div>
                );
              })}
            </div>
          </div></div>
        </div>

        <aside className="card" style={picked ? { position: 'sticky', top: 90 } : undefined}>
          {!picked ? (<>
            <div className="card-head"><h3>Live room availability</h3><span className="xs muted">{fmtShort(f.in)} → {fmtShort(f.out)}</span></div>
            <div className="card-body">
              <RoomPicker checkIn={f.in} checkOut={f.out} adults={f.adults} kids={f.children} categoryId={f.categoryId}
                onPick={(categoryId, roomNo) => set({ categoryId, roomNo })} onShowAll={() => set({ categoryId: '', roomNo: '' })} />
              {f.categoryId && store.availableCount(f.categoryId, f.in, f.out) > 0 && (
                <button type="button" className="btn btn-light w-full mt-16" onClick={() => setLater(true)}>Continue without a room number (assign at check-in)</button>
              )}
              {!f.categoryId && <p className="xs muted mt-16">Click a green room to select it and see the bill.</p>}
            </div>
          </>) : (<>
          <div className="card-head"><h3>4. Bill & payment</h3><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setLater(false); set({ roomNo: '' }); }}>Change room</button></div>
          <div className="card-body small">
            <div className="walk-pick">
              <div className="summary-line"><span>Room</span><span>{f.roomNo ? `${f.roomNo} · ` : 'At check-in · '}{getCategory(f.categoryId)?.name}</span></div>
              <div className="summary-line"><span>Stay</span><span>{fmtShort(f.in)} → {fmtShort(f.out)} · {bill.nights} night(s)</span></div>
              <div className="summary-line"><span>Guests</span><span>{f.adults} adult(s), {f.children} child(ren)</span></div>
              {f.guest.name && <div className="summary-line"><span>Name</span><span>{f.guest.name}{f.guest.phone && ` · ${f.guest.phone}`}</span></div>}
              {f.services.length > 0 && <div className="summary-line"><span>Add-ons</span><span>{[...new Set(f.services.map((x) => store.services.find((s) => s.id === x.id)?.name))].join(', ')}</span></div>}
            </div>
            <div className="summary-line"><span>Room ({bill.nights}N × {inr(bill.rate)})</span><span>{inr(bill.room)}</span></div>
            <div className="summary-line"><span>Services</span><span>{inr(bill.svc)}</span></div>
            <Field label="Approved discount (₹)" error={e.discount}><input type="number" className="input" value={f.discount} min="0" onChange={(ev) => set({ discount: Math.max(0, Number(ev.target.value)) })} /></Field>
            <div className="summary-line"><span>GST 12%</span><span>{inr(bill.tax)}</span></div>
            <div className="summary-line summary-total"><span>Total</span><span>{inr(bill.total)}</span></div>
            <div className="pills w-full mt-16">{['Cash', 'Card', 'UPI'].map((m) => <button key={m} className={`pill ${f.method === m ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => set({ method: m })}>{m}</button>)}</div>
            <div className="pills w-full mt-8">{['Full', 'Advance'].map((m) => <button key={m} className={`pill ${f.payType === m ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => set({ payType: m })}>{m} payment</button>)}</div>
            {f.payType === 'Advance' && <Field label="Advance amount (₹)" error={e.advance} className="mt-8"><input type="number" className="input" min="0" value={f.advance} onChange={(ev) => set({ advance: digits(ev.target.value, 8) })} /></Field>}
            <div className="notice gold mt-16">Collect now: <b>&nbsp;{inr(collect)}</b>&nbsp;· Balance {inr(bill.total - collect)}</div>
            <button className="btn btn-gold btn-lg w-full mt-16" onClick={submit} disabled={saving}><CheckCircle2 size={17} /> {saving ? 'Saving…' : 'Confirm & Generate Booking ID'}</button>
          </div>
          </>)}
        </aside>
      </div>

      {paid && <PaymentSuccess title={`${paid.method} Received`} amount={paid.collect} method={paid.method} bookingId={paid.id} onDone={() => setPaid(null)} />}
      <Modal open={!!done} onClose={() => nav('/app/bookings')} title="Walk-in Booking Confirmed" footer={<><button className="btn btn-light" onClick={() => window.print()}><Printer size={15} /> Print</button>{done && done.checkIn <= TODAY && <Link to={`/app/check-in?id=${done.id}`} className="btn btn-primary"><LogIn size={15} /> Proceed to Check-in</Link>}</>}>
        {done && <div className="center"><div className="icon-circle"><CheckCircle2 size={40} /></div><div className="ticket mt-16"><div className="xs muted">BOOKING ID</div><div className="booking-id">{done.id}</div></div>{done.collect > 0
          ? <div className="notice green mt-16"><CheckCircle2 size={18} /> <b>{inr(done.collect)} {done.method} received</b>&nbsp;from {done.name}{done.balance > 0 ? ` · Balance ${inr(done.balance)}` : ' · Fully paid'}</div>
          : <div className="notice gold mt-16">No money collected yet · Balance {inr(done.balance)}</div>}{store.bookings.some((b) => b.id === done.id) && <SendConfirmation bk={store.bookings.find((b) => b.id === done.id)} />}</div>}
      </Modal>
    </>
  );
}

/* ======================= Check-in ======================= */
export function CheckIn() {
  const store = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  // the chosen booking is part of the address, so Back (and the browser's back) returns to the list
  const id = sp.get('id') || '';
  const setId = (v, replace = false) => setSp(v ? { id: v } : {}, { replace });
  const [q, setQ] = useState(id);
  const [room, setRoom] = useState('');
  const [verified, setVerified] = useState({ id: false, details: false });
  const [done, setDone] = useState(null);
  useEffect(() => { setQ(id); setRoom(''); setVerified({ id: false, details: false }); }, [id]);
  const bk = store.bookings.find((b) => b.id.toLowerCase() === id.toLowerCase());
  const pending = store.bookings.filter((b) => b.status === 'Confirmed' && !stayEnded(b) && b.checkIn <= addDays(TODAY, 1));
  const ended = stayEnded(bk);
  const early = arrivesLater(bk);
  const canCheckIn = canCheckInNow(bk);
  const rooms = bk ? store.assignableRooms(bk.categoryId, bk.checkIn, bk.checkOut, bk.id) : [];
  // rooms of this type that are not ready yet (cleaning, occupied…): shown greyed out so staff still see every room number
  const notReady = bk ? store.rooms.filter((r) => r.categoryId === bk.categoryId && !rooms.some((x) => x.no === r.no)).sort((a, b) => a.no.localeCompare(b.no, undefined, { numeric: true })) : [];

  const confirm = async () => {
    if (bk.kyc.status !== 'Verified') return toast('Verify KYC before check-in', 'error');
    if (!verified.id || !verified.details) return toast('Complete the identity verification checklist', 'error');
    if (!room) return toast('Assign a room number', 'error');
    if (!(await store.act('CHECK_IN', { id: bk.id, roomNo: room }, user.name))) return;
    setDone({ id: bk.id, room, name: bk.guest.name });
  };

  return (
    <>
      <PageHead title="Guest Check-in" backTo={id ? '/app/check-in' : undefined} backLabel={id ? 'Back to list' : undefined} sub="Retrieve booking → verify guest & KYC → assign room → confirm." />
      <div className="split">
        <div className="col gap-24">
          <form className="card card-pad row" onSubmit={(e) => { e.preventDefault(); setId(q.trim()); }}>
            <SuggestInput style={{ flex: 1 }} placeholder="Enter Booking ID (e.g. RS-2026-1001)" value={q} onChange={setQ}
              items={store.bookings.filter(canCheckInNow).map((b) => ({ text: b.id, hint: b.guest.name }))}
              onPick={(it) => setId(it.text)} />
            <button className="btn btn-primary">Retrieve</button>
          </form>

          {id && !bk && <div className="notice red">No booking found for "{id}".</div>}
          {bk && bk.status !== 'Confirmed' && <div className="notice gold">Booking {bk.id} is <b>&nbsp;{bk.status}</b>&nbsp;— check-in not applicable.</div>}
          {early && (
            <div className="notice gold">
              <b>Check-in opens on {fmtDate(bk.checkIn)}.</b> Booking {bk.id} ({bk.guest.name}) arrives on {fmtShort(bk.checkIn)}, and early check-in is not allowed.
              If the guest has arrived early, change the booking dates in <b>Bookings</b> first (when a room is free), then check them in.
            </div>
          )}
          {ended && (
            <div className="notice red">
              <Link to="/app/bookings" className="btn btn-light btn-sm">Open Bookings</Link>
              <b>Check-in not possible.</b> Booking {bk.id} was for {fmtShort(bk.checkIn)} → {fmtShort(bk.checkOut)}, and that stay has already ended. The guest did not arrive.
              Cancel it from <b>Bookings</b> (the refund follows the cancellation policy), or make a new booking if the guest is here now.
            </div>
          )}
          {canCheckIn && (
            <>
              <div className="card"><div className="card-head"><h3>Reservation</h3><Badge>{bk.channel}</Badge></div><div className="card-body"><BookingDetailBody bk={room ? { ...bk, roomNo: `${room} (selected)` } : bk} /></div></div>
              <div className="card"><div className="card-head"><h3>Identity verification</h3><Badge>{bk.kyc.status}</Badge></div><div className="card-body">
                <div className="row wrap" style={{ alignItems: 'flex-start', gap: 20 }}>
                  <div style={{ width: 220, height: 140, borderRadius: 10, background: 'linear-gradient(135deg,#E6F0FF,#fff)', border: '1px dashed #b9c8dc', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }} className="navy"><FileImage size={34} /><div className="xs mt-8">{bk.kyc.file}</div><button className="btn btn-ghost btn-sm mt-8" onClick={() => viewKyc(bk, toast)}><Eye size={14} /> View document</button></div>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <dl className="kv"><dt>Document</dt><dd>{bk.kyc.type}</dd><dt>Number</dt><dd>{bk.kyc.number}</dd><dt>Name on booking</dt><dd>{bk.guest.name}</dd><dt>Age / Gender</dt><dd>{bk.guest.age} / {bk.guest.gender}</dd></dl>
                    <div className="col gap-8 mt-16">
                      <label className="check small"><input type="checkbox" checked={verified.id} onChange={(e) => setVerified({ ...verified, id: e.target.checked })} /> Original ID matches the uploaded document & guest</label>
                      <label className="check small"><input type="checkbox" checked={verified.details} onChange={(e) => setVerified({ ...verified, details: e.target.checked })} /> Guest details & contact number confirmed</label>
                    </div>
                    {bk.kyc.status !== 'Verified' && (
                      <div className="row mt-16">
                        <button className="btn btn-success btn-sm" onClick={() => { store.act('VERIFY_KYC', { id: bk.id, status: 'Verified' }, user.name); toast('KYC marked verified'); }}><ShieldCheck size={14} /> Mark KYC Verified</button>
                        <button className="btn btn-light btn-sm" onClick={() => { store.act('VERIFY_KYC', { id: bk.id, status: 'Rejected' }, user.name); toast('KYC rejected — collect a new ID', 'error'); }}><ShieldX size={14} /> Reject</button>
                      </div>
                    )}
                  </div>
                </div>
              </div></div>
            </>
          )}
          {!id && (
            <div className="card"><div className="card-head"><h3>Pending check-ins</h3></div>
              <div className="table-wrap"><table className="table"><thead><tr><th>Booking ID</th><th>Guest</th><th>Room type</th><th>Room No.</th><th>Booked</th><th>Arrival</th><th>KYC</th><th /></tr></thead>
                <tbody>{pending.map((b) => <tr key={b.id}><td className="booking-id">{b.id}</td><td>{b.guest.name}</td><td>{getCategory(b.categoryId).name}</td><td>{b.roomNo ? <b>{b.roomNo}</b> : <span className="muted xs">Assign at check-in</span>}</td><td className="small" style={{ whiteSpace: 'nowrap' }}>{bookedShort(b)}</td><td>{fmtShort(b.checkIn)}</td><td><Badge>{b.kyc.status}</Badge></td><td className="right">{arrivesLater(b) ? <Badge tone="b-amber">Arrives {fmtShort(b.checkIn)}</Badge> : <button className="btn btn-primary btn-sm" onClick={() => setId(b.id)}>Select</button>}</td></tr>)}</tbody></table></div>
            </div>
          )}
        </div>

        {canCheckIn && (
          <aside className="card" style={{ position: 'sticky', top: 90 }}>
            <div className="card-head"><h3>Assign room</h3></div>
            <div className="card-body">
              <p className="small muted mb-16">{getCategory(bk.categoryId).name} — clean & available rooms{bk.roomNo ? ` (pre-assigned: ${bk.roomNo})` : ''}:</p>
              <div className="room-assign">
                {rooms.map((r) => <button key={r.no} type="button" className={`btn ${room === r.no ? 'btn-primary' : 'btn-light'}`} onClick={() => setRoom(r.no)} aria-pressed={room === r.no}><BedDouble size={15} /> {r.no}</button>)}
              </div>
              {!rooms.length && <div className="notice red small">No clean room of this type is free right now. Ask housekeeping to prioritise one of the rooms below, or upgrade the guest.</div>}
              {notReady.length > 0 && (
                <>
                  <p className="xs muted mt-16 mb-8">Not ready / not free:</p>
                  <div className="room-assign">
                    {notReady.map((r) => <span key={r.no} className="room-chip-off" title={r.status}><BedDouble size={13} /> {r.no}<small>{r.status}</small></span>)}
                  </div>
                </>
              )}
              {room && <div className="notice gold small mt-16"><BedDouble size={15} /> Room <b>&nbsp;{room}&nbsp;</b> will be assigned to {bk.guest.name}.</div>}
              <div className="summary-line small mt-24"><span>Balance due</span><b>{inr(Math.max(0, bk.payment.total - bk.payment.paid))}</b></div>
              <div className="col gap-8 small mt-8">
                {[['KYC verified', bk.kyc.status === 'Verified'], ['Identity checklist', verified.id && verified.details], ['Room assigned', !!room]].map(([l, ok]) => <div key={l} className="row gap-8" style={{ color: ok ? 'var(--success)' : 'var(--muted)' }}><CheckCircle2 size={16} /> {l}</div>)}
              </div>
              <button className="btn btn-gold btn-lg w-full mt-24" onClick={confirm}><LogIn size={17} /> Complete Check-in</button>
            </div>
          </aside>
        )}
      </div>
      <Modal open={!!done} onClose={() => { setDone(null); setId('', true); }} title="Check-in Complete" footer={<><button className="btn btn-light" onClick={() => window.print()}><Printer size={15} /> Print</button><button className="btn btn-primary" onClick={() => { setDone(null); setId('', true); }}>Done</button></>}>
        {done && <div className="center"><div className="icon-circle"><CheckCircle2 size={40} /></div><h3 className="mt-16">Welcome, {done.name}!</h3><p className="muted">Booking <b className="booking-id">{done.id}</b> checked in to <b>Room {done.room}</b> at {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}. Room status set to <Badge>Occupied</Badge></p><p className="xs muted mt-8">The check-in notification has been queued.</p></div>}
      </Modal>
    </>
  );
}

/* ======================= Invoice (shared) ======================= */
export function Invoice({ bk, extras = 0 }) {
  const HOTEL = useHotel();
  const bill = calcBill({ categoryId: bk.categoryId, checkIn: bk.checkIn, checkOut: bk.checkOut, services: bk.services, coupon: bk.coupon, couponTerms: bk.couponTerms });
  const extraTax = Math.round(extras * 0.12);
  const total = bill.total + extras + extraTax;
  const cat = getCategory(bk.categoryId);
  return (
    <div className="invoice" style={{ '--watermark': `url("${HOTEL.logo && HOTEL.logo !== '/logo.png' ? HOTEL.logo : '/logo-mark.png'}")` }}>
      <div className="ih">
        <div className="row"><img src={HOTEL.logo && HOTEL.logo !== '/logo.png' ? HOTEL.logo : '/logo-mark.png'} alt="" style={{ width: 64 }} /><div><div className="brand-name">Royal <span>Stay</span></div><div className="xs muted">{HOTEL.address}</div><div className="xs muted">GSTIN {HOTEL.gstin || '36ABCDE1234F1Z5'} · {HOTEL.phone}</div></div></div>
        <div className="right"><div className="serif navy bold" style={{ fontSize: 22 }}>TAX INVOICE</div><div className="small">INV-{bk.id.slice(-4)}-{TODAY.replace(/-/g, '')}</div><div className="xs muted">{fmtDate(TODAY)}</div></div>
      </div>
      <div className="grid g-2 small mb-16">
        <div><div className="xs muted">BILLED TO</div><b>{bk.guest.name}</b><div>{bk.guest.phone}</div><div>{bk.guest.email}</div></div>
        <div className="right"><div className="xs muted">STAY</div><b className="booking-id">{bk.id}</b><div>{cat.name} · {bk.roomNo ? `Room ${bk.roomNo}` : 'Room to be assigned'}</div><div>{fmtDate(bk.checkIn)} → {fmtDate(bk.checkOut)}</div></div>
      </div>
      <table className="table">
        <thead><tr><th>Description</th><th className="right">Qty</th><th className="right">Rate</th><th className="right">Amount</th></tr></thead>
        <tbody>
          <tr><td>Room charges — {cat.name}</td><td className="right">{bill.nights} N</td><td className="right">{inr(bill.rate)}</td><td className="right">{inr(bill.room)}</td></tr>
          {bk.services.map((s) => <tr key={`${s.id}-${s.option || ''}`}><td>{serviceLabel(s)}</td><td className="right">{s.qty}</td><td className="right">{inr(s.price ?? servicePrice(s.id, bk.categoryId, s.option))}</td><td className="right">{inr((s.price ?? servicePrice(s.id, bk.categoryId, s.option)) * s.qty)}</td></tr>)}
          {extras > 0 && <tr><td>Additional charges (in-stay services)</td><td className="right">1</td><td className="right">{inr(extras)}</td><td className="right">{inr(extras)}</td></tr>}
        </tbody>
      </table>
      <div style={{ maxWidth: 300, marginLeft: 'auto' }} className="small mt-16">
        {bill.discount > 0 && <div className="summary-line success-t"><span>Discount</span><span>− {inr(bill.discount)}</span></div>}
        <div className="summary-line"><span>CGST 6% + SGST 6%</span><span>{inr(bill.tax + extraTax)}</span></div>
        <div className="summary-line summary-total"><span>Grand Total</span><span>{inr(total)}</span></div>
        <div className="summary-line"><span>Amount paid</span><span>{inr(bk.payment.paid)}</span></div>
        <div className="summary-line bold"><span>Balance</span><span>{inr(Math.max(0, total - bk.payment.paid))}</span></div>
      </div>
      <p className="xs muted center mt-24">Thank you for staying with Royal Stay. We look forward to welcoming you again.</p>
    </div>
  );
}

/* ======================= Check-out ======================= */
export function CheckOut() {
  const store = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const id = sp.get('id') || '';
  const setId = (v, replace = false) => setSp(v ? { id: v } : {}, { replace });
  const [method, setMethod] = useState('Card');
  const [invoice, setInvoice] = useState(null);
  const inHouse = store.bookings.filter((b) => b.status === 'Checked-in');
  const bk = store.bookings.find((b) => b.id === id && b.status === 'Checked-in');
  const extras = bk ? store.serviceRequests.filter((r) => r.bookingId === bk.id && r.extra).reduce((s, r) => s + r.charge, 0) : 0;
  const bill = bk && calcBill({ categoryId: bk.categoryId, checkIn: bk.checkIn, checkOut: bk.checkOut, services: bk.services, coupon: bk.coupon, couponTerms: bk.couponTerms });
  const total = bk ? bill.total + extras + Math.round(extras * 0.12) : 0;
  const balance = bk ? Math.max(0, total - bk.payment.paid) : 0;

  const finish = async () => {
    const snapshot = { ...bk };
    if (!(await store.act('CHECK_OUT', { id: bk.id, total, collected: balance, method }, user.name))) return;
    toast(`Room ${bk.roomNo} checked out → sent to housekeeping`);
    setInvoice({ bk: { ...snapshot, payment: { ...snapshot.payment, paid: snapshot.payment.paid + balance } }, extras });
    setId('', true);
  };

  return (
    <>
      <PageHead title="Guest Check-out" backTo={id ? '/app/check-out' : undefined} backLabel={id ? 'Back to list' : undefined} sub="Review charges, collect balance, generate the final invoice. Room moves to Cleaning Required automatically." />
      <div className="split">
        <div className="card">
          <div className="card-head"><h3>In-house guests</h3><Badge tone="b-navy">{inHouse.length}</Badge></div>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Room</th><th>Guest</th><th>Booking</th><th>Departure</th><th>Balance</th><th /></tr></thead>
            <tbody>{inHouse.map((b) => (
              <tr key={b.id} style={id === b.id ? { background: 'var(--gold-50)' } : undefined}>
                <td><b className="navy" style={{ fontSize: 18 }}>{b.roomNo}</b></td><td><b>{b.guest.name}</b><div className="xs muted">{b.guest.phone}</div></td><td className="booking-id small">{b.id}</td>
                <td>{fmtShort(b.checkOut)} {b.checkOut === TODAY && <Badge tone="b-amber">Today</Badge>}</td>
                <td>{inr(Math.max(0, b.payment.total - b.payment.paid))}</td>
                <td className="right"><button className="btn btn-primary btn-sm" onClick={() => setId(b.id)}>Select</button></td>
              </tr>
            ))}</tbody>
          </table>{!inHouse.length && <Empty title="No guests in-house" />}</div>
        </div>

        <aside className="card" style={{ position: 'sticky', top: 90 }}>
          <div className="card-head"><h3>Final bill</h3>{bk && <span className="booking-id small">{bk.id}</span>}</div>
          <div className="card-body small">
            {!bk ? <Empty icon="Receipt" title="Select a guest to check out" /> : (
              <>
                <div className="row mb-16"><div className="avatar navy">{bk.roomNo}</div><div><b>{bk.guest.name}</b><div className="xs muted">{getCategory(bk.categoryId).name} · {bill.nights} night(s)</div></div></div>
                <div className="summary-line"><span>Room charges</span><span>{inr(bill.room)}</span></div>
                <div className="summary-line"><span>Service charges</span><span>{inr(bill.svc + extras)}</span></div>
                {bill.discount > 0 && <div className="summary-line success-t"><span>Discounts</span><span>− {inr(bill.discount)}</span></div>}
                <div className="summary-line"><span>Taxes (GST 12%)</span><span>{inr(bill.tax + Math.round(extras * 0.12))}</span></div>
                <div className="summary-line bold"><span>Total</span><span>{inr(total)}</span></div>
                <div className="summary-line success-t"><span>Advance / paid</span><span>− {inr(bk.payment.paid)}</span></div>
                <div className="summary-line summary-total"><span>Balance to collect</span><span>{inr(balance)}</span></div>
                {balance > 0 && <div className="pills w-full mt-16">{['Cash', 'Card', 'UPI'].map((m) => <button key={m} className={`pill ${method === m ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setMethod(m)}>{m}</button>)}</div>}
                <button className="btn btn-gold btn-lg w-full mt-16" onClick={finish}><LogOut size={17} /> {balance > 0 ? `Collect ${inr(balance)} & Check-out` : 'Complete Check-out'}</button>
              </>
            )}
          </div>
        </aside>
      </div>
      <Modal open={!!invoice} onClose={() => setInvoice(null)} title="Final Invoice" size="lg" footer={<><button className="btn btn-light" onClick={() => window.print()}><Printer size={15} /> Print</button>{API_MODE && invoice && <button className="btn btn-light" onClick={() => openFile(`/bookings/${invoice.bk.id}/invoice.pdf`)}><Download size={15} /> PDF</button>}<button className="btn btn-primary" onClick={() => setInvoice(null)}><FileText size={15} /> Done</button></>}>
        {invoice && <><div className="notice green mb-16"><CheckCircle2 size={16} /> Checked out. Room {invoice.bk.roomNo} → <b>&nbsp;Cleaning Required</b>. The check-out notification has been queued.</div><Invoice bk={invoice.bk} extras={invoice.extras} /></>}
      </Modal>
    </>
  );
}
