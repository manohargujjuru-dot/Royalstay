import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarCheck, User, Lock, LogOut, History, Eye, XCircle, BadgeCheck, Mail, Phone, MapPin, Download, Sparkles, ShieldCheck, FileText } from 'lucide-react';
import BookingAddons, { canAddServices } from '../../components/BookingAddons';
import { Img, Badge, Modal, Field, Empty, Tabs, PasswordInput, useToast } from '../../components/ui';
import { digits, letters, fullNameError, phoneError, cityError, addressError, newPasswordError, confirmError, firstErrors } from '../../utils/validate';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/HotelStore';
import { inr, fmtDate, fmtDateTime, bookedOn, nights, getCategory, servicePrice, serviceLabel, qtyLabel, initials, payStatus, TODAY } from '../../utils/helpers';
import { IMG } from '../../data/mock';
import { BookingQR } from './Booking';
import { API_MODE, openFile } from '../../api/client';

/** Refund % per cancellation policy based on days before check-in. */
export const refundPct = (checkIn) => {
  const days = (new Date(checkIn) - new Date(TODAY)) / 86400000;
  if (days > 7) return 100;
  if (days >= 3) return 80;
  if (days >= 1) return 50;
  return 0;
};

export function BookingDetailBody({ bk }) {
  const cat = getCategory(bk.categoryId);
  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start', position: 'relative' }}>
        <div style={{ position: 'absolute', right: 0, top: 0 }} className="hide-sm"><BookingQR code={bk.id} size={92} /></div>
        <div style={{ width: 120, height: 84, borderRadius: 10, overflow: 'hidden', flexShrink: 0 }}><Img src={cat?.images[0]} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
        <div>
          <div className="booking-id">{bk.id}</div>
          <b className="navy serif" style={{ fontSize: 18 }}>{cat?.name}</b>
          <div className="row gap-8 mt-8 wrap"><Badge>{bk.status}</Badge><Badge>{bk.channel}</Badge><Badge>{payStatus(bk.payment)}</Badge></div>
        </div>
      </div>
      <div className="grid g-2 mt-24" style={{ gap: 20 }}>
        <dl className="kv">
          <dt>Check-in</dt><dd>{fmtDate(bk.checkIn)}</dd>
          <dt>Check-out</dt><dd>{fmtDate(bk.checkOut)}</dd>
          <dt>Nights</dt><dd>{nights(bk.checkIn, bk.checkOut)}</dd>
          <dt>Guests</dt><dd>{bk.adults} adult(s), {bk.children} child(ren)</dd>
          <dt>Room No.</dt><dd>{bk.roomNo ? <>Room {bk.roomNo}{bk.status === 'Confirmed' && <span className="badge b-gold" style={{ marginLeft: 6 }}>Reserved for you</span>}</> : 'Assigned at check-in'}</dd>
        </dl>
        <dl className="kv">
          <dt>Guest</dt><dd>{bk.guest.name}</dd>
          <dt>Contact</dt><dd>{bk.guest.phone}</dd>
          <dt>KYC</dt><dd>{bk.kyc.type} <Badge>{bk.kyc.status}</Badge></dd>
          <dt>Booked on</dt><dd>{bookedOn(bk)}</dd>
        </dl>
      </div>
      {bk.additionalGuests?.length > 0 && (
        <>
          <h4 className="mt-24 mb-8">Additional guests</h4>
          {bk.additionalGuests.map((g, i) => <div key={i} className="small">{[g.name, g.age, g.gender, g.contact, g.address].filter(Boolean).join(' · ')}</div>)}
        </>
      )}
      <h4 className="mt-24 mb-8">Booking history</h4>
      <ol className="timeline">
        <li><b>Booked</b> {bookedOn(bk)} · {bk.channel}{bk.createdBy ? ` · by ${bk.createdBy}` : ''}</li>
        {bk.checkedInAt && <li><b>Checked in</b> {fmtDateTime(bk.checkedInAt)} · Room {bk.roomNo}</li>}
        {bk.checkedOutAt && <li><b>Checked out</b> {fmtDateTime(bk.checkedOutAt)}</li>}
        {bk.status === 'Cancelled' && <li><b>Cancelled</b>{bk.payment.refunded > 0 && ` · ${inr(bk.payment.refunded)} refunded`}</li>}
      </ol>
      <h4 className="mt-24 mb-8">Charges</h4>
      <div className="small">
        {bk.services.map((s) => <div key={`${s.id}-${s.option || ''}`} className="summary-line"><span>{serviceLabel(s)} {qtyLabel(s)}</span><span>{inr((s.price ?? servicePrice(s.id, bk.categoryId, s.option)) * s.qty)}</span></div>)}
        <div className="summary-line"><span>Total (incl. taxes)</span><b>{inr(bk.payment.total)}</b></div>
        <div className="summary-line success-t"><span>Paid ({bk.payment.method})</span><span>{inr(bk.payment.paid)}</span></div>
        {bk.payment.refunded > 0 && <div className="summary-line" style={{ color: '#6d28d9' }}><span>Refunded</span><span>{inr(bk.payment.refunded)}</span></div>}
        {bk.status !== 'Cancelled' && <div className="summary-line summary-total"><span>Balance due</span><span>{inr(Math.max(0, bk.payment.total - bk.payment.paid))}</span></div>}
      </div>
    </>
  );
}

/** Show only the last 4 characters of an ID number (the server already masks; mock data does not). */
const maskId = (n = '') => (!n || n === '—' || /[X•*]/.test(n) || n.length <= 4 ? n : '•'.repeat(n.length - 4) + n.slice(-4));

/** The guest's KYC: one record per guest — the ID document they gave most recently (each new upload replaces it). */
function KycCard({ bookings }) {
  const withDoc = bookings.filter((b) => b.kyc && b.kyc.type && b.kyc.type !== '—');
  const latest = [...withDoc].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || (b.pk || 0) - (a.pk || 0) || b.id.localeCompare(a.id))[0];
  return (
    <div className="card mt-24">
      <div className="card-head"><h3>KYC / Identity Document</h3>{latest && <Badge>{latest.kyc.status}</Badge>}</div>
      <div className="card-body">
        {!latest ? (
          <Empty icon="ShieldCheck" title="No ID document on file" text="You will upload a government ID (Aadhaar, Passport, Driving Licence…) when you make your first booking." />
        ) : (
          <div className="kyc-list">
            <div className="kyc-doc">
              <div className="kyc-icon"><FileText size={20} /></div>
              <dl className="kv kyc-kv">
                <dt>Document</dt><dd><b className="navy">{latest.kyc.type}</b></dd>
                <dt>Number</dt><dd className="kyc-num">{maskId(latest.kyc.number)}</dd>
                {latest.kyc.file && <><dt>File</dt><dd className="kyc-file">{latest.kyc.file}</dd></>}
                <dt>Last updated</dt><dd>{fmtDate(latest.createdAt)} · with booking <span className="booking-id">{latest.id}</span></dd>
                <dt>Status</dt><dd><Badge>{latest.kyc.status}</Badge></dd>
              </dl>
            </div>
            <div className="xs muted row gap-8"><ShieldCheck size={14} /> This is the ID you gave most recently; uploading a new ID with your next booking replaces it here. It is stored securely and is visible only to authorised front-desk staff.</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Account() {
  const { user, logout, updateProfile, changePassword } = useAuth();
  const { bookings, act } = useStore();
  const toast = useToast();
  const nav = useNavigate();
  const [tab, setTab] = useState('bookings');
  const [bt, setBt] = useState('Upcoming');
  const [view, setView] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [addFor, setAddFor] = useState(null);
  const [p, setP] = useState({ name: user.name, email: user.email, phone: user.phone || '', address: user.address || '', city: user.city || '' });
  const [pw, setPw] = useState({ cur: '', n1: '', n2: '' });
  const [pwErrs, setPwErrs] = useState({});
  const [pErrs, setPErrs] = useState({});

  const mine = bookings.filter((b) => b.customerId === user.id || b.guest.email === user.email);
  const lists = {
    // a confirmed stay whose dates have passed (guest never arrived) is no longer "upcoming"
    Upcoming: mine.filter((b) => b.status === 'Checked-in' || (b.status === 'Confirmed' && b.checkOut > TODAY)),
    Past: mine.filter((b) => b.status === 'Checked-out' || (b.status === 'Confirmed' && b.checkOut <= TODAY)),
    Cancelled: mine.filter((b) => b.status === 'Cancelled'),
  };

  const doCancel = () => {
    const amt = Math.round((cancel.payment.paid * refundPct(cancel.checkIn)) / 100);
    act('CANCEL_BOOKING', { id: cancel.id, refund: amt }, user.name);
    toast(`Booking ${cancel.id} cancelled. Refund of ${inr(amt)} initiated.`);
    setCancel(null);
  };
  const cleanProfile = { name: letters, city: letters, phone: (v) => digits(v, 10) };
  const editProfile = (k) => (ev) => {
    const value = cleanProfile[k] ? cleanProfile[k](ev.target.value) : ev.target.value;
    setP({ ...p, [k]: value });
    setPErrs({ ...pErrs, [k]: '', form: '' });
  };
  const saveProfile = async (e) => {
    e.preventDefault();
    const found = firstErrors({ name: fullNameError(p.name), phone: phoneError(p.phone), city: cityError(p.city), address: addressError(p.address) });
    setPErrs(found);
    if (Object.keys(found).length) return;
    const r = await updateProfile({ ...p, name: p.name.trim(), city: p.city.trim(), address: p.address.trim() });
    if (r.ok) toast('Profile updated');
    else setPErrs({ form: r.error });
  };
  const editPw = (k) => (ev) => { setPw({ ...pw, [k]: ev.target.value }); setPwErrs({ ...pwErrs, [k]: '' }); };
  const savePw = async (e) => {
    e.preventDefault();
    const found = firstErrors({
      cur: pw.cur ? '' : 'Enter your current password',
      n1: newPasswordError(pw.n1) || (pw.n1 === pw.cur ? 'Choose a password different from the current one' : ''),
      n2: confirmError(pw.n1, pw.n2),
    });
    setPwErrs(found);
    if (Object.keys(found).length) return;
    const r = await changePassword(pw.cur, pw.n1);
    if (!r.ok) return setPwErrs({ cur: r.error });
    setPw({ cur: '', n1: '', n2: '' });
    toast('Password changed successfully');
  };

  const side = [['bookings', 'My Bookings', CalendarCheck], ['profile', 'Profile', User], ['password', 'Change Password', Lock]];

  return (
    <>
      <section className="page-hero" style={{ backgroundImage: `url(${IMG.lobby})`, padding: '56px 0' }}>
        <div className="container row" style={{ justifyContent: 'flex-start', textAlign: 'left' }}>
          <div className="avatar" style={{ width: 72, height: 72, fontSize: 24 }}>{initials(user.name)}</div>
          <div>
            <h1 style={{ fontSize: 30 }}>Welcome, {user.name.split(' ')[0]}</h1>
            <p className="row gap-8" style={{ marginTop: 4 }}>{user.verified !== false ? <><BadgeCheck size={16} color="var(--gold)" /> Verified member</> : 'Please verify your email'} · {mine.length} booking(s)</p>
          </div>
        </div>
      </section>
      <section className="section-sm">
        <div className="container acct">
          <div className="card acct-side" style={{ padding: 10 }}>
            {side.map(([k, l, I]) => (
              <button key={k} onClick={() => setTab(k)} className="sb-link w-full" style={tab === k ? { background: 'var(--light-blue)', color: 'var(--navy)', fontWeight: 600 } : { color: 'var(--text)' }}><I size={18} /> {l}</button>
            ))}
            <button onClick={() => { logout(); nav('/'); }} className="sb-link w-full" style={{ color: 'var(--error)' }}><LogOut size={18} /> Logout</button>
          </div>

          <div>
            {tab === 'bookings' && (
              <div className="card">
                <div className="card-head"><h3>My Bookings</h3><Link to="/book" className="btn btn-gold btn-sm">+ New Booking</Link></div>
                <div style={{ padding: '0 22px' }}><Tabs tabs={Object.keys(lists).map((k) => ({ value: k, label: k, count: lists[k].length }))} value={bt} onChange={setBt} /></div>
                <div className="card-body col gap-16">
                  {!lists[bt].length && <Empty icon="CalendarX" title={`No ${bt.toLowerCase()} bookings`} text={bt === 'Upcoming' ? 'Plan your next royal getaway today.' : ''} />}
                  {lists[bt].map((b) => {
                    const cat = getCategory(b.categoryId);
                    return (
                      <div key={b.id} className="card bk-card">
                        <div className="row wrap bk-row">
                          <div className="bk-thumb"><Img src={cat.images[0]} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                          <div className="bk-main">
                            <div className="row between wrap"><span className="booking-id">{b.id}</span><Badge>{b.status}</Badge></div>
                            <b className="navy serif" style={{ fontSize: 17 }}>{cat.name}</b>
                            <div className="small muted">{fmtDate(b.checkIn)} → {fmtDate(b.checkOut)} · {nights(b.checkIn, b.checkOut)} night(s) · {b.adults + b.children} guest(s)</div>
                            <div className="row between wrap mt-8">
                              <div className="small"><b>{inr(b.payment.total)}</b> <Badge>{payStatus(b.payment)}</Badge></div>
                              <div className="row gap-8 wrap bk-actions">
                                <button className="btn btn-light btn-sm" onClick={() => setView(b)}><Eye size={14} /> Details</button>
                                {canAddServices(b) && <button className="btn btn-gold btn-sm" onClick={() => setAddFor(b)}><Sparkles size={14} /> Add-on services</button>}
                                {b.status === 'Confirmed' && b.checkOut > TODAY && <button className="btn btn-sm btn-ghost" style={{ color: 'var(--error)' }} onClick={() => setCancel(b)}><XCircle size={14} /> Cancel</button>}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'profile' && (
              <form className="card" onSubmit={saveProfile} noValidate>
                <div className="card-head"><h3>Profile Information</h3></div>
                <div className="card-body">
                  <div className="form-grid">
                    <Field label="Full Name" error={pErrs.name}><div className="input-icon"><User size={16} /><input className={`input ${pErrs.name ? 'invalid' : ''}`} maxLength={80} value={p.name} onChange={editProfile('name')} /></div></Field>
                    <Field label="Email" hint="Your sign-in email cannot be changed"><div className="input-icon"><Mail size={16} /><input className="input" value={p.email} readOnly /></div></Field>
                    <Field label="Mobile" error={pErrs.phone}><div className="input-icon"><Phone size={16} /><input className={`input ${pErrs.phone ? 'invalid' : ''}`} inputMode="numeric" value={p.phone} onChange={editProfile('phone')} /></div></Field>
                    <Field label="City" error={pErrs.city}><input className={`input ${pErrs.city ? 'invalid' : ''}`} value={p.city} onChange={editProfile('city')} /></Field>
                    <Field label="Address" className="full" error={pErrs.address}><div className="input-icon"><MapPin size={16} /><input className={`input ${pErrs.address ? 'invalid' : ''}`} maxLength={300} value={p.address} onChange={editProfile('address')} /></div></Field>
                  </div>
                  {pErrs.form && <div className="err mt-16">{pErrs.form}</div>}
                  <button className="btn btn-primary mt-24">Save Changes</button>
                </div>
              </form>
            )}
            {tab === 'profile' && <KycCard bookings={mine} />}

            {tab === 'password' && (
              <form className="card" onSubmit={savePw} style={{ maxWidth: 520 }} noValidate>
                <div className="card-head"><h3>Change Password</h3></div>
                <div className="card-body col gap-16">
                  <Field label="Current Password" error={pwErrs.cur}><PasswordInput autoComplete="current-password" label="current password" value={pw.cur} onChange={editPw('cur')} invalid={pwErrs.cur} /></Field>
                  <Field label="New Password" hint="At least 8 characters, with a letter and a number" error={pwErrs.n1}><PasswordInput autoComplete="new-password" label="new password" value={pw.n1} onChange={editPw('n1')} invalid={pwErrs.n1} /></Field>
                  <Field label="Confirm New Password" error={pwErrs.n2}><PasswordInput autoComplete="new-password" label="confirm password" value={pw.n2} onChange={editPw('n2')} invalid={pwErrs.n2} /></Field>
                  <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>Update Password</button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      <Modal open={!!view} onClose={() => setView(null)} title="Booking Details" size="lg" footer={<><button className="btn btn-light" onClick={() => (API_MODE && view ? openFile(`/bookings/${view.id}/invoice.pdf`) : window.print())}><Download size={15} /> {API_MODE ? 'Invoice PDF' : 'Download'}</button><button className="btn btn-primary" onClick={() => setView(null)}>Close</button></>}>
        {view && <><BookingDetailBody bk={view} /><BookingAddons bk={view} /></>}
      </Modal>
      <Modal open={!!addFor} onClose={() => setAddFor(null)} title="Add-on Services" size="lg" footer={<button className="btn btn-primary" onClick={() => setAddFor(null)}>Done</button>}>
        {addFor && (
          <>
            <div className="small mb-8"><span className="booking-id">{addFor.id}</span> · <b className="navy">{getCategory(addFor.categoryId)?.name}</b> · {fmtDate(addFor.checkIn)} → {fmtDate(addFor.checkOut)}</div>
            <BookingAddons bk={addFor} />
          </>
        )}
      </Modal>
      <Modal open={!!cancel} onClose={() => setCancel(null)} title="Cancel Booking" footer={<><button className="btn btn-light" onClick={() => setCancel(null)}>Keep Booking</button><button className="btn btn-danger" onClick={doCancel}>Confirm Cancellation</button></>}>
        {cancel && (
          <>
            <p>Are you sure you want to cancel <b className="booking-id">{cancel.id}</b>?</p>
            <div className="notice gold mt-16"><History size={16} /> As per our cancellation policy you are eligible for a <b>&nbsp;{refundPct(cancel.checkIn)}% refund&nbsp;</b> = {inr((cancel.payment.paid * refundPct(cancel.checkIn)) / 100)}</div>
            <p className="xs muted mt-8">Refunds are credited to the original payment method within 5–7 working days. <Link to="/policies/cancellation" className="gold">View policy</Link></p>
          </>
        )}
      </Modal>
    </>
  );
}
