import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Upload, FileCheck2, Plus, Trash2, Tag, CreditCard, Smartphone, Landmark, Lock, Loader2, Download, Rotate3d, ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import RoomTour from '../../components/tour';
import RoomNumberPicker from '../../components/RoomNumberPicker';
import { useHotel } from '../../utils/hotel';
import { Img, Field, Qty, Modal, Badge, PasswordInput, useToast, LogoLoader } from '../../components/ui';
import { useStore } from '../../context/HotelStore';
import { useAuth } from '../../context/AuthContext';
import { KYC_TYPES } from '../../data/mock';
import QRCode from 'qrcode';
import SendConfirmation from '../../components/SendConfirmation';
import Celebration from '../../components/Celebration';
import ServiceModal, { readPendingAddons, clearPendingAddons } from '../../components/ServiceModal';
import { normalizeServiceLines } from '../../utils/serviceRules';
import PaymentSuccess from '../../components/PaymentSuccess';
import { useOffers } from '../../utils/promo';
import { API_MODE, api, openFile } from '../../api/client';
import { inr, nights, fmtDate, bookedOn, calcBill, TODAY, addDays, getCategory, getService, getCoupon, setCatalog, servicePrice, serviceLabel, qtyLabel, priceFrom, stayGaps, fmtShort, roomFits, guestLimits } from '../../utils/helpers';
import AgeInput from '../../components/AgeInput';
import { useConfirm } from '../../components/ConfirmDialog';
import ExtraBed from '../../components/ExtraBed';
import { digits, letters, idInput, idRule, idError, guestErrors, extraGuestErrors } from '../../utils/validate';

const STEPS = ['Dates & Guests', 'Select Room', 'Add-on Services', 'Guest & KYC', 'Review', 'Payment'];

export function Stepper({ steps, current }) {
  return (
    <div className="stepper">
      {steps.map((s, i) => (
        <div key={s} className={`step ${i < current ? 'done' : ''} ${i === current ? 'current' : ''}`}>
          <div className="dot">{i < current ? <Check size={16} /> : i + 1}</div>{s}
        </div>
      ))}
    </div>
  );
}

export function BillSummary({ b, bill, compact }) {
  const cat = getCategory(b.categoryId);
  return (
    <div className="card card-pad" style={{ position: compact ? 'static' : 'sticky', top: 96 }}>
      <h3 style={{ fontSize: 18 }} className="serif">Booking Summary</h3>
      {cat && (
        <div className="row mt-16" style={{ alignItems: 'flex-start' }}>
          <div style={{ width: 84, height: 64, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}><Img src={cat.images[0]} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
          <div><b className="navy">{cat.name}</b><div className="xs muted">{cat.bed} · {cat.size} sq.ft</div></div>
        </div>
      )}
      <div className="mt-16 small">
        <div className="summary-line"><span className="muted">Check-in</span><b>{fmtDate(b.in)}</b></div>
        <div className="summary-line"><span className="muted">Check-out</span><b>{fmtDate(b.out)}</b></div>
        <div className="summary-line"><span className="muted">Guests</span><b>{b.adults} Adult(s), {b.children} Child(ren)</b></div>
      </div>
      <div style={{ borderTop: '1px solid var(--border)', marginTop: 8, paddingTop: 8 }} className="small">
        <div className="summary-line"><span>Room ({inr(bill.rate)} × {bill.nights}N)</span><span>{inr(bill.room)}</span></div>
        {b.services.map((s) => <div key={`${s.id}-${s.option || ''}`} className="summary-line"><span className="muted">{serviceLabel(s)} {qtyLabel(s)}</span><span>{inr(servicePrice(s.id, b.categoryId, s.option) * s.qty)}</span></div>)}
        {bill.discount > 0 && <div className="summary-line success-t"><span>Discount {b.coupon && `(${b.coupon})`}</span><span>− {inr(bill.discount)}</span></div>}
        <div className="summary-line"><span>GST (12%)</span><span>{inr(bill.tax)}</span></div>
        <div className="summary-line summary-total"><span>Total</span><span>{inr(bill.total)}</span></div>
      </div>
      <div className="notice gold xs mt-16"><ShieldCheck size={15} /> Secure booking · Instant confirmation with a unique Booking ID</div>
    </div>
  );
}

export function KycUpload({ kyc, onChange, error }) {
  const ask = useConfirm();
  return (
    <div className="form-grid">
      <Field label="ID Document Type *"><select className="select" value={kyc.type} onChange={(e) => onChange({ ...kyc, type: e.target.value, number: '', ...(kyc.reuseFrom && { reuseFrom: undefined, file: '' }) })}>{KYC_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Document Number *" error={error?.number}><input className={`input ${error?.number ? 'invalid' : ''}`} value={kyc.number} inputMode={idRule(kyc.type).digits ? 'numeric' : 'text'} placeholder={idRule(kyc.type).hint}
        onChange={(e) => onChange({ ...kyc, number: idInput(kyc.type, e.target.value), ...(kyc.reuseFrom && { reuseFrom: undefined, file: '' }) })} /></Field>
      <div className="full">
        <label className="upload" style={{ display: 'block', borderColor: error?.file ? 'var(--error)' : undefined }}>
          <input type="file" accept=".jpg,.jpeg,.png,.pdf" hidden onChange={(e) => { const file = e.target.files[0]; if (!file) return; if (file.size > 5 * 1024 * 1024) return ask({ tone: 'warning', alert: true, title: 'File too large', message: `${file.name} is ${(file.size / 1048576).toFixed(1)} MB. Please upload a photo or PDF of your ID under 5 MB.`, confirmText: 'Choose another file' }); onChange({ ...kyc, file: file.name, fileObj: file, data: '' }); }} />
          {kyc.file ? (
            <div className="row" style={{ justifyContent: 'center' }}><FileCheck2 className="success-t" /> <b>{kyc.file}</b> <span className="muted small">— click to replace</span></div>
          ) : (
            <><Upload className="navy" /><div className="bold mt-8">Upload front & back of your ID</div><div className="xs muted">JPG, PNG or PDF · max 5 MB · stored privately, visible to authorised staff only</div></>
          )}
        </label>
        {error?.file && <span className="err">{error.file}</span>}
      </div>
    </div>
  );
}

/** Name, age, gender, contact and address for every guest travelling with the primary guest. */
export function AdditionalGuests({ list, errors = {}, onChange }) {
  const patch = (i, k, v) => onChange(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return list.map((g, i) => (
    <div key={i} className="guest-row">
      <Field label={`Guest ${i + 2} name *`} error={errors[`ag${i}`]}><input className="input" value={g.name} onChange={(e) => patch(i, 'name', letters(e.target.value))} /></Field>
      <Field label="Age *" error={errors[`ag${i}age`]}><input className="input" inputMode="numeric" value={g.age} onChange={(e) => patch(i, 'age', digits(e.target.value, 3))} /></Field>
      <Field label="Gender"><select className="select" value={g.gender} onChange={(e) => patch(i, 'gender', e.target.value)}>{['Male', 'Female', 'Other'].map((o) => <option key={o}>{o}</option>)}</select></Field>
      <Field label="Contact" error={errors[`ag${i}contact`]}><input className="input" inputMode="numeric" value={g.contact || ''} onChange={(e) => patch(i, 'contact', digits(e.target.value, 10))} /></Field>
      <Field label="Address"><input className="input" value={g.address || ''} onChange={(e) => patch(i, 'address', e.target.value)} placeholder="Same as primary if blank" /></Field>
      <button type="button" className="btn btn-icon btn-ghost" aria-label={`Remove guest ${i + 2}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={16} color="var(--error)" /></button>
    </div>
  ));
}

function SoldOutInfo({ id, b, availableCount, onPick }) {
  const { full, next } = stayGaps(availableCount, id, b.in, b.out);
  return (
    <div className="xs mt-8">
      <span className="muted">{full.length > 0 ? `Fully booked on ${full.map(fmtShort).join(', ')}. ` : 'No single room is free for the whole stay. '}</span>
      {next
        ? <button type="button" className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); onPick(next); }}>Next free: {fmtShort(next.in)} → {fmtShort(next.out)} · use these dates</button>
        : <span className="muted">No free dates in the next 60 days.</span>}
    </div>
  );
}

/* The booking in progress is kept for the browser tab. Phones often reload the page while the camera or
   gallery is open (to choose the ID document); without this the guest was sent back to room selection. */
const DRAFT = 'royalstay-booking-draft';
const DRAFT_MAX_AGE = 45 * 60 * 1000;
const readDraft = (sp) => {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT));
    if (!d || Date.now() - d.at > DRAFT_MAX_AGE || d.b.in < TODAY) return null;
    // a link to a different room or different dates starts a fresh booking
    if ((sp.get('room') && sp.get('room') !== d.b.categoryId) || (sp.get('in') && sp.get('in') !== d.b.in) || (sp.get('out') && sp.get('out') !== d.b.out)) return null;
    return d;
  } catch { return null; }
};
const fileFromData = (k) => {
  try {
    const [head, body] = k.data.split(',');
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    return new File([bytes], k.file, { type: head.slice(5, head.indexOf(';')) });
  } catch { return null; }
};
const saveDraft = (step, b) => {
  const { card, upi, agree, ...rest } = b; // payment details are never stored
  const kyc = { type: b.kyc.type, number: b.kyc.number, file: b.kyc.data ? b.kyc.file : '', data: b.kyc.data || '' };
  const write = (k) => sessionStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), step, b: { ...rest, kyc: k } }));
  try { write(kyc); } catch { try { write({ ...kyc, file: '', data: '' }); } catch { /* storage full or blocked */ } }
};
export const clearBookingDraft = () => sessionStorage.removeItem(DRAFT);

export default function Booking() {
  const [sp] = useSearchParams();
  const { user } = useAuth();
  const store = useStore();
  const hotel = useHotel();
  const nav = useNavigate();
  const toast = useToast();
  const [draft] = useState(() => readDraft(sp));
  const [step, setStep] = useState(() => (draft ? Math.min(draft.step, 4) : sp.get('room') ? 1 : 0));
  const [errs, setErrs] = useState({});
  const [tour, setTour] = useState(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponErr, setCouponErr] = useState('');
  const [paying, setPaying] = useState(false);
  const [saved, setSaved] = useState(null); // coupon celebration
  const offers = useOffers();
  const [showCoupons, setShowCoupons] = useState(false);
  useEffect(() => { if (offers.length) setCatalog({ coupons: Object.fromEntries(offers.map((o) => [o.code, o])) }); }, [offers]);
  const [b, setB] = useState(() => (draft ? {
    payMode: 'full', method: 'UPI', upi: '', card: { no: '', name: '', exp: '', cvv: '' }, agree: false,
    ...draft.b,
    services: [...draft.b.services, ...readPendingAddons().filter((l) => !draft.b.services.some((x) => x.id === l.id))],
    kyc: { ...draft.b.kyc, ...(draft.b.kyc.data && { fileObj: fileFromData(draft.b.kyc) }) },
  } : {
    in: sp.get('in') || TODAY, out: sp.get('out') || addDays(TODAY, 2), adults: Number(sp.get('adults') || 2), children: Number(sp.get('children') || 0),
    categoryId: sp.get('room') || '', roomNo: '', coupon: '',
    services: readPendingAddons(),
    guest: { name: user?.name || '', email: user?.email || '', phone: user?.phone || '', gender: 'Female', age: '', address: user?.address || '' },
    additionalGuests: [], kyc: { type: 'Aadhaar Card', number: '', file: '' },
    payMode: 'full', method: 'UPI', upi: '', card: { no: '', name: '', exp: '', cvv: '' }, agree: false,
  }));
  const set = (patch) => setB((x) => ({ ...x, ...patch }));
  useEffect(() => { if (!paying) saveDraft(step, b); }, [step, b, paying]);
  // keep a copy of the chosen ID file too (if it is small enough), so a reload does not lose it
  useEffect(() => {
    const f = b.kyc.fileObj;
    if (!f || b.kyc.data || f.size > 3 * 1024 * 1024) return;
    const r = new FileReader();
    r.onload = () => setB((x) => (x.kyc.fileObj === f ? { ...x, kyc: { ...x.kyc, data: r.result } } : x));
    r.readAsDataURL(f);
  }, [b.kyc.fileObj]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (draft?.step >= 3 && draft.b.kyc.number && !draft.b.kyc.data) toast('Your booking was restored. Please choose your ID document again.', 'info'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { clearPendingAddons(); }, []);
  // keep every add-on date inside the stay, also after the dates are changed
  useEffect(() => {
    setB((x) => {
      if (!x.services.some((s) => !s.date || s.date < x.in || s.date > x.out)) return x;
      return { ...x, services: x.services.map((s) => ({ ...s, date: !s.date || s.date < x.in || s.date > x.out ? x.in : s.date })) };
    });
  }, [b.in, b.out]);
  const bill = calcBill({ categoryId: b.categoryId, checkIn: b.in, checkOut: b.out, services: b.services, coupon: b.coupon });
  const n = nights(b.in, b.out);
  const payNow = b.payMode === 'full' ? bill.total : Math.round(bill.total * 0.3);

  // Rooms left per category for the chosen dates, as the server counts them right now
  const [checked, setChecked] = useState(null); // { key, map }
  const [checking, setChecking] = useState(false);
  const stayKey = `${b.in}|${b.out}|${b.adults}|${b.children}`;
  const fits = (c) => roomFits(c, b.adults, b.children);
  // add-ons follow the rules for these guests and dates (a meal plan covers every guest and night, a guide max the stay's days…)
  useEffect(() => {
    const fixed = normalizeServiceLines(b.services, store.services, { guests: b.adults + b.children, nights: nights(b.in, b.out) });
    if (fixed !== b.services) set({ services: fixed });
  }, [b.adults, b.children, b.in, b.out, b.services, store.services]); // eslint-disable-line react-hooks/exhaustive-deps
  // never ask for more guests than the biggest room holds (old links could carry adults=6)
  const maxGuests = guestLimits(store.categories);
  useEffect(() => {
    if (b.adults > maxGuests.adults || b.children > maxGuests.children) set({ adults: Math.min(b.adults, maxGuests.adults), children: Math.min(b.children, maxGuests.children) });
  }, [maxGuests.adults, maxGuests.children]); // eslint-disable-line react-hooks/exhaustive-deps
  const fetchRooms = async () => {
    let map;
    if (API_MODE) {
      const rows = await api.get(`/availability?checkIn=${b.in}&checkOut=${b.out}&adults=${b.adults}&children=${b.children}`);
      map = Object.fromEntries(rows.map((r) => [r.categoryId, r.available]));
      store.refresh(['blocks']);
    } else {
      map = Object.fromEntries(store.categories.map((c) => [c.id, fits(c) ? store.availableCount(c.id, b.in, b.out) : 0]));
    }
    setChecked({ key: stayKey, map });
    return map;
  };
  const roomsLeft = (id) => (checked?.key === stayKey ? checked.map[id] || 0 : store.availableCount(id, b.in, b.out));

  /** Send the guest back to room selection as soon as the chosen room cannot be booked. */
  const soldOut = () => {
    setStep(1);
    setErrs({ room: `${getCategory(b.categoryId)?.name || 'This room'} is not available for ${fmtDate(b.in)} → ${fmtDate(b.out)}. Pick another room or change your dates.` });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (n < 1 || paying) return undefined;
    const check = () => { fetchRooms().catch(() => {}); };
    check();
    const t = setInterval(check, 15000);
    window.addEventListener('focus', check);
    return () => { clearInterval(t); window.removeEventListener('focus', check); };
  }, [stayKey, step, paying]); // eslint-disable-line react-hooks/exhaustive-deps

  // the room can be taken by someone else while the guest is still filling in the later steps
  useEffect(() => {
    if (step < 2 || paying || checked?.key !== stayKey) return;
    if (!checked.map[b.categoryId]) soldOut();
  }, [checked]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeDates = (dates) => { setErrs({}); set(dates); };

  const validate = () => {
    const e = {};
    if (step === 0) {
      if (b.in < TODAY) e.in = 'Check-in cannot be in the past';
      if (n < 1) e.out = 'Check-out must be after check-in';
      else if (n > 30) e.out = 'Maximum stay is 30 nights per booking';
    }
    if (step === 1 && !b.categoryId) e.room = 'Please select a room category';
    if (step === 3) {
      Object.assign(e, guestErrors(b.guest, { emailRequired: true }), extraGuestErrors(b.additionalGuests, b.adults, b.children));
      e.kyc = {};
      if (idError(b.kyc.type, b.kyc.number)) e.kyc.number = idError(b.kyc.type, b.kyc.number);
      if (!b.kyc.file) e.kyc.file = 'Please upload your ID document';
      if (!Object.keys(e.kyc).length) delete e.kyc;
    }
    if (step === 5) {
      if (b.method === 'UPI' && !/^[\w.-]+@[\w]+$/.test(b.upi)) e.upi = 'Enter a valid UPI ID (e.g. name@okaxis)';
      if (b.method === 'Card') {
        if (b.card.no.replace(/\s/g, '').length !== 16) e.cardNo = '16-digit card number';
        if (!b.card.name.trim()) e.cardName = 'Required';
        const [, mm, yy] = b.card.exp.match(/^(0[1-9]|1[0-2])\/(\d{2})$/) || [];
        if (!mm) e.exp = 'MM/YY';
        else if (`20${yy}-${mm}` < TODAY.slice(0, 7)) e.exp = 'Card has expired';
        if (!/^\d{3}$/.test(b.card.cvv)) e.cvv = '3 digits';
      }
      if (!b.agree) e.agree = 'Please accept the terms & cancellation policy';
    }
    setErrs(e);
    return !Object.keys(e).length;
  };
  const next = async () => {
    if (!validate()) return;
    setChecking(true);
    try {
      // the first check shows the logo loader for at least 1.5 seconds
      const [map] = await Promise.all([fetchRooms(), new Promise((done) => setTimeout(done, step === 0 ? 1500 : 0))]);
      if (step === 0 &&!Object.values(map).some((v) => v > 0)) return setErrs({ stay: 'No room is available for these dates and guests. Please change your dates.' });
      if (step >= 1 && !map[b.categoryId]) return soldOut();
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setChecking(false);
    }
    return undefined;
  };
  const back = () => { setErrs({}); setStep(step - 1); };

  const [detail, setDetail] = useState(null); // service whose pop-up is open
  const removeService = (id) => set({ services: b.services.filter((s) => s.id !== id) });
  const saveService = (id, lines) => { set({ services: [...b.services.filter((s) => s.id !== id), ...lines] }); setDetail(null); toast(`${getService(id)?.name} added to your booking`); };

  const applyCoupon = async (picked) => {
    const code = (typeof picked === 'string' ? picked : couponInput).trim().toUpperCase();
    if (typeof picked === 'string') setCouponInput(code);
    if (!code) return setCouponErr('Enter a coupon code');
    setCouponErr('');
    let c = getCoupon(code);
    if (API_MODE) {
      try {
        c = await api.get(`/coupons/validate?code=${encodeURIComponent(code)}&category=${b.categoryId}`);
        setCatalog({ coupons: { [code]: c } });
      } catch (e) { return setCouponErr(e.message); }
    }
    if (!c) return setCouponErr('Invalid coupon code');
    if (c.category && c.category !== b.categoryId) return setCouponErr(`${code} is valid only for ${getCategory(c.category).name}`);
    set({ coupon: code });
    // the live catalogue already holds this coupon, so the saving can be calculated now
    const saving = calcBill({ categoryId: b.categoryId, checkIn: b.in, checkOut: b.out, services: b.services }).total
      - calcBill({ categoryId: b.categoryId, checkIn: b.in, checkOut: b.out, services: b.services, coupon: code }).total;
    setSaved({ code, label: c.label, saving });
    setShowCoupons(false);
  };
  // what each listed coupon would save on this stay (the advertised offers are already in the catalogue)
  const savingWith = (code) => bill.total - calcBill({ categoryId: b.categoryId, checkIn: b.in, checkOut: b.out, services: b.services, coupon: code }).total;

  const pay = async () => {
    if (!validate()) return;
    setPaying(true);
    try {
      const map = await fetchRooms();
      if (!map[b.categoryId]) { setPaying(false); soldOut(); return; }
      // API mode: creates the booking (held), uploads the ID document, confirms payment via the gateway.
      const id = await store.createBooking({
        guest: { ...b.guest, age: Number(b.guest.age) }, customerId: user?.id, categoryId: b.categoryId, roomNo: b.roomNo || null,
        checkIn: b.in, checkOut: b.out, adults: b.adults, children: b.children, channel: 'Online', services: b.services,
        additionalGuests: b.additionalGuests, coupon: b.coupon, payMode: b.payMode,
        kyc: { ...b.kyc, status: 'Pending' }, payment: { total: bill.total, paid: payNow, method: b.method },
      }, b.guest.name);
      clearBookingDraft();
      nav(`/booking/success/${id}`, { state: { paid: payNow, method: b.method } });
    } catch (e) {
      toast(e.message, 'error');
      setPaying(false);
      if (e.status === 409 && b.roomNo && /Room \d+/.test(e.message)) { // that room number was just taken
        set({ roomNo: '' }); setStep(1); setErrs({ room: `${e.message}. Please pick another room number, or choose "Any available room".` }); window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.status === 409) soldOut(); // someone else booked it in the last moment
    }
  };

  const cats = store.categories.filter((c) => c.status === 'Active');

  return (
    <section className="section-sm" style={{ background: 'var(--bg)' }}>
      <div className="container">
        <h1 className="serif center" style={{ fontSize: 34 }}>Book Your Royal Stay</h1>
        <p className="center muted mb-24">Complete the steps below — it takes less than 3 minutes</p>
        <div className="card card-pad mb-24"><Stepper steps={STEPS} current={step} /></div>

        <div className="split">
          <div className="card card-pad">
            {/* STEP 0 – dates */}
            {step === 0 && (
              <>
                <h2 className="mb-16" style={{ fontSize: 22 }}>When are you staying?</h2>
                <div className="form-grid">
                  <Field label="Check-in date" error={errs.in}><input type="date" className="input" min={TODAY} value={b.in} onChange={(e) => set({ in: e.target.value, out: e.target.value >= b.out ? addDays(e.target.value, 1) : b.out })} /></Field>
                  <Field label="Check-out date" error={errs.out}><input type="date" className="input" min={addDays(b.in, 1)} value={b.out} onChange={(e) => set({ out: e.target.value })} /></Field>
                  <Field label="Adults"><div><Qty value={Math.min(b.adults, maxGuests.adults)} min={1} max={maxGuests.adults} onChange={(v) => set({ adults: v })} /></div></Field>
                  <Field label="Children (below 12)"><div><Qty value={Math.min(b.children, maxGuests.children)} max={maxGuests.children} onChange={(v) => set({ children: v })} /></div></Field>
                </div>
                {(b.adults >= maxGuests.adults || b.children >= maxGuests.children) && (
                  <div className="notice small mt-16">One room holds up to <b>{maxGuests.adults} adults + {maxGuests.children} children</b> (the {[...store.categories].sort((x, y) => y.adults - x.adults)[0]?.name || 'largest room'}). For a bigger group, make a separate booking for each room, or call us on <a href={`tel:${hotel.phone.replace(/\s/g, '')}`} className="bold navy">{hotel.phone}</a>.</div>
                )}
                <div className="notice mt-24"><b>{n} night(s)</b>&nbsp;· Check-in from {hotel.checkInTime}, check-out by {hotel.checkOutTime}</div>
                {n > 0 && n <= 30 && (
                  <>
                    <h3 className="mt-24 mb-8" style={{ fontSize: 17 }}>Room availability for {fmtDate(b.in)} → {fmtDate(b.out)}</h3>
                    {errs.stay && <div className="notice red mb-16">{errs.stay}</div>}
                    <div className="col gap-8">
                      {cats.map((c) => {
                        const left = fits(c) ? roomsLeft(c.id) : 0;
                        return (
                          <div key={c.id} className="card" style={{ padding: 12 }}>
                            <div className="row between wrap">
                              <b className="navy">{c.name}</b>
                              {!fits(c) ? <Badge tone="b-red">Exceeds capacity</Badge> : left ? <Badge tone="b-green">{left} available</Badge> : <Badge tone="b-red">Not available</Badge>}
                            </div>
                            {fits(c) && !left && <SoldOutInfo id={c.id} b={b} availableCount={store.availableCount} onPick={changeDates} />}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}

            {/* STEP 1 – room */}
            {step === 1 && (
              <>
                <h2 className="mb-8" style={{ fontSize: 22 }}>Select a room category</h2>
                <p className="muted small mb-16">Live availability for {fmtDate(b.in)} → {fmtDate(b.out)}</p>
                {errs.room && <div className="notice red mb-16">{errs.room}</div>}
                <div className="col gap-16 refresh-in">
                  {cats.map((c) => {
                    const ok = fits(c);
                    const avail = ok ? roomsLeft(c.id) : 0;
                    const disabled = !avail;
                    // a coupon limited to another room type would be refused at payment, so it is dropped here
                    const choose = () => { setErrs({}); set({ categoryId: c.id, ...(b.categoryId !== c.id && { roomNo: '' }), ...(getCoupon(b.coupon)?.category && getCoupon(b.coupon).category !== c.id && { coupon: '' }) }); };
                    return (
                      <div key={c.id} className={`option ${b.categoryId === c.id && !disabled ? 'selected' : ''}`} style={disabled ? { opacity: 0.7, cursor: 'not-allowed' } : undefined} onClick={() => !disabled && choose()}>
                        <div className="row" style={{ alignItems: 'stretch', gap: 16 }}>
                          <div style={{ width: 150, minHeight: 100, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }} className="hide-sm"><Img src={c.images[0]} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                          <div style={{ flex: 1 }}>
                            <div className="row between wrap">
                              <b className="navy serif" style={{ fontSize: 18 }}>{c.name}</b>
                              {!ok ? <Badge tone="b-red">Exceeds capacity</Badge> : avail ? <Badge tone="b-green">{avail} available</Badge> : <Badge tone="b-red">Sold out</Badge>}
                            </div>
                            {ok && !avail && <SoldOutInfo id={c.id} b={b} availableCount={store.availableCount} onPick={changeDates} />}
                            <div className="xs muted mt-8">{c.bed} · {c.size} sq.ft · Up to {c.adults} adults, {c.children} children</div>
                            <div className="xs muted">{c.amenities.slice(0, 5).join(' · ')}</div>
                            <div className="row between mt-8 wrap">
                              <div className="price" style={{ fontSize: 20 }}>{inr(c.rate)} <small>/ night · {inr(c.rate * n)} total</small></div>
                              <button type="button" className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setTour({ cat: c }); }}><Rotate3d size={15} /> 360° View</button>
                            </div>
                          </div>
                        </div>
                        {/* tapping a room type opens all its rooms as blocks, right here under it */}
                        {b.categoryId === c.id && !disabled && (
                          <RoomNumberPicker categoryId={c.id} checkIn={b.in} checkOut={b.out} value={b.roomNo}
                            onChange={(roomNo) => set({ roomNo })} onTour={(room) => setTour({ cat: c, room })} />
                        )}
                      </div>
                    );
                  })}
                </div>
                <ExtraBed cat={getCategory(b.categoryId)} children={b.children} nights={n} date={b.in} services={b.services} onChange={(services) => set({ services })} />
              </>
            )}

            {/* STEP 2 – services */}
            {step === 2 && (
              <>
                <h2 className="mb-8" style={{ fontSize: 22 }}>Enhance your stay</h2>
                <p className="muted small mb-16">Optional — selected services are added to your booking amount automatically.</p>
                <ExtraBed cat={getCategory(b.categoryId)} children={b.children} nights={n} date={b.in} services={b.services} onChange={(services) => set({ services })} />
                <div className="col gap-16">
                  {store.services.filter((s) => s.available).map((s) => {
                    const mine = b.services.filter((x) => x.id === s.id);
                    const from = priceFrom(s);
                    const amount = mine.reduce((sum, x) => sum + servicePrice(x.id, b.categoryId, x.option) * x.qty, 0);
                    return (
                      <div key={s.id} className={`option ${mine.length ? 'selected' : ''}`}>
                        <div className="row svc-row" style={{ gap: 14, alignItems: 'flex-start' }}>
                          <div style={{ width: 80, height: 64, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}><Img src={s.image} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="row between wrap"><b className="navy">{s.name}</b><b>{from.prefix}{inr(s.options?.length ? from.amount : servicePrice(s.id, b.categoryId))} <span className="xs muted">{from.unit}</span></b></div>
                            <div className="xs muted">{s.desc}</div>
                            {mine.length > 0 && (
                              <div className="svc-chosen">
                                {mine.map((x) => <div key={x.option || x.id}>{x.option ? `${x.option} · ` : ''}<b>{qtyLabel(x)}</b></div>)}
                                <div className="muted">{fmtDate(mine[0].date)}{mine[0].time ? `, ${mine[0].time}` : ''} · <b className="navy">{inr(amount)}</b></div>
                              </div>
                            )}
                          </div>
                          <div className="col gap-8 svc-actions">
                            <button type="button" className={`btn btn-sm ${mine.length ? 'btn-light' : 'btn-outline'}`} onClick={() => setDetail(s)}>{mine.length ? 'Edit' : <><Plus size={14} /> Add</>}</button>
                            {mine.length > 0 && <button type="button" className="btn btn-sm btn-danger" onClick={() => removeService(s.id)}><Trash2 size={14} /> Remove</button>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* STEP 3 – guest & KYC */}
            {step === 3 && (
              <>
                <h2 className="mb-16" style={{ fontSize: 22 }}>Primary guest details</h2>
                <div className="form-grid">
                  {[['name', 'Full Name *', letters], ['email', 'Email *', (v) => v.trim()], ['phone', 'Mobile *', (v) => digits(v, 10)]].map(([k, l, clean]) => (
                    <Field key={k} label={l} error={errs[k]}><input className={`input ${errs[k] ? 'invalid' : ''}`} inputMode={k === 'phone' ? 'numeric' : k === 'email' ? 'email' : 'text'} value={b.guest[k]} onChange={(e) => set({ guest: { ...b.guest, [k]: clean(e.target.value) } })} /></Field>
                  ))}
                  <Field label="Age *"><AgeInput value={b.guest.age} error={errs.age} onChange={(age) => set({ guest: { ...b.guest, age } })} /></Field>
                  <Field label="Gender"><select className="select" value={b.guest.gender} onChange={(e) => set({ guest: { ...b.guest, gender: e.target.value } })}>{['Female', 'Male', 'Other'].map((g) => <option key={g}>{g}</option>)}</select></Field>
                  <Field label="Address *" error={errs.address}><input className={`input ${errs.address ? 'invalid' : ''}`} value={b.guest.address} onChange={(e) => set({ guest: { ...b.guest, address: e.target.value } })} /></Field>
                </div>

                <div className="row between mt-24 mb-8">
                  <h3 style={{ fontSize: 17 }}>Additional guests</h3>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={b.additionalGuests.length >= b.adults + b.children - 1} onClick={() => set({ additionalGuests: [...b.additionalGuests, { name: '', age: '', gender: 'Male', contact: '', address: '' }] })}><Plus size={14} /> Add guest</button>
                </div>
                {!b.additionalGuests.length && <p className="xs muted">You can add up to {b.adults + b.children - 1} more guest(s).</p>}
                <AdditionalGuests list={b.additionalGuests} errors={errs} onChange={(additionalGuests) => set({ additionalGuests })} />
                {errs.party && <div className="err mt-8">{errs.party}</div>}

                <h3 className="mt-24 mb-8" style={{ fontSize: 17 }}>Identity verification (KYC)</h3>
                <p className="xs muted mb-16">Mandatory as per government guest-registration rules. Only authorised hotel staff can view your document.</p>
                <KycUpload kyc={b.kyc} onChange={(kyc) => set({ kyc })} error={errs.kyc} />
              </>
            )}

            {/* STEP 4 – review */}
            {step === 4 && (
              <>
                <h2 className="mb-16" style={{ fontSize: 22 }}>Review your booking</h2>
                <div className="grid g-2" style={{ gap: 16 }}>
                  <div className="card" style={{ padding: 16, background: 'var(--light-blue)', border: 'none' }}>
                    <div className="row between"><b className="navy">Stay</b><button className="btn btn-ghost btn-sm" onClick={() => setStep(0)}>Edit</button></div>
                    <div className="small">{getCategory(b.categoryId)?.name} · {b.roomNo ? <b>Room {b.roomNo}</b> : 'room assigned at check-in'}<br />{fmtDate(b.in)} → {fmtDate(b.out)} ({n}N)<br />{b.adults} adult(s), {b.children} child(ren)</div>
                  </div>
                  <div className="card" style={{ padding: 16, background: 'var(--light-blue)', border: 'none' }}>
                    <div className="row between"><b className="navy">Guest</b><button className="btn btn-ghost btn-sm" onClick={() => setStep(3)}>Edit</button></div>
                    <div className="small">{b.guest.name}<br />{b.guest.email} · {b.guest.phone}<br />KYC: {b.kyc.type} ({b.kyc.file})</div>
                  </div>
                </div>
                <div className="card mt-16" style={{ padding: 16 }}>
                  <div className="row between"><b className="navy">Add-on services</b><button className="btn btn-ghost btn-sm" onClick={() => setStep(2)}>Edit</button></div>
                  {b.services.length ? b.services.map((s) => <div key={`${s.id}-${s.option || ''}`} className="summary-line small"><span>{serviceLabel(s)} {qtyLabel(s)} <span className="muted">({fmtDate(s.date)}{s.time ? `, ${s.time}` : ''})</span></span><span>{inr(servicePrice(s.id, b.categoryId, s.option) * s.qty)}</span></div>) : <p className="xs muted">No services added</p>}
                </div>
                <h3 className="mt-24 mb-8" style={{ fontSize: 17 }}>Have a coupon?</h3>
                {b.coupon ? (
                  <div className="notice green"><Tag size={16} /> <b>{b.coupon}</b> applied — {getCoupon(b.coupon)?.label} <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => set({ coupon: '' })}>Remove</button></div>
                ) : (
                  <>
                    <div className="row">
                      <input className={`input ${couponErr ? 'invalid' : ''}`} placeholder="Enter coupon code" value={couponInput} onChange={(e) => { setCouponInput(e.target.value); setCouponErr(''); }} style={{ maxWidth: 260 }} />
                      <button className="btn btn-outline" onClick={() => applyCoupon()}>Apply</button>
                    </div>
                    {couponErr && <div className="err mt-8">{couponErr}</div>}
                    {offers.length > 0 && (
                      <button type="button" className="coupon-toggle" aria-expanded={showCoupons} onClick={() => setShowCoupons(!showCoupons)}>
                        <Tag size={14} /> {showCoupons ? 'Hide coupons' : `Show coupons (${offers.length})`}
                      </button>
                    )}
                    {showCoupons && (
                      <div className="coupon-list">
                        {offers.map((o) => {
                          const other = o.category && o.category !== b.categoryId;
                          const save = other ? 0 : savingWith(o.code);
                          return (
                            <div key={o.code} className={`coupon-card ${other ? 'off' : ''}`}>
                              <span className="coupon-code">{o.code}</span>
                              <div className="coupon-info">
                                <b>{o.label}</b>
                                <span className="xs">{other ? `Valid only for ${getCategory(o.category)?.name || 'another room type'}` : save > 0 ? `You save ${inr(save)} on this booking` : 'Applies to this booking'}</span>
                              </div>
                              <button type="button" className="btn btn-gold btn-sm" disabled={other} onClick={() => applyCoupon(o.code)}>Apply</button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* STEP 5 – payment */}
            {step === 5 && (
              <>
                <h2 className="mb-16" style={{ fontSize: 22 }}>Secure payment</h2>
                <div className="grid g-2" style={{ gap: 12 }}>
                  {[['full', 'Pay full amount', bill.total], ['advance', 'Pay 30% advance now', Math.round(bill.total * 0.3)]].map(([k, l, v]) => (
                    <div key={k} className={`option ${b.payMode === k ? 'selected' : ''}`} onClick={() => set({ payMode: k })}>
                      <b className="navy">{l}</b><div className="price" style={{ fontSize: 20 }}>{inr(v)}</div>
                      {k === 'advance' && <div className="xs muted">Balance {inr(bill.total - v)} payable at check-out</div>}
                    </div>
                  ))}
                </div>
                <h3 className="mt-24 mb-8" style={{ fontSize: 16 }}>Payment method</h3>
                <div className="pills mb-16">
                  {[['UPI', Smartphone], ['Card', CreditCard], ['Net Banking', Landmark]].map(([m, I]) => (
                    <button key={m} className={`pill row gap-8 ${b.method === m ? 'active' : ''}`} onClick={() => set({ method: m })}><I size={15} /> {m}</button>
                  ))}
                </div>
                {b.method === 'UPI' && <Field label="UPI ID" error={errs.upi}><input className="input" placeholder="yourname@okaxis" value={b.upi} onChange={(e) => set({ upi: e.target.value })} /></Field>}
                {b.method === 'Card' && (
                  <div className="form-grid">
                    <Field label="Card Number" error={errs.cardNo} className="full"><input className="input" placeholder="4111 1111 1111 1111" maxLength={19} value={b.card.no} onChange={(e) => set({ card: { ...b.card, no: e.target.value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim() } })} /></Field>
                    <Field label="Name on Card" error={errs.cardName} className="full"><input className="input" value={b.card.name} onChange={(e) => set({ card: { ...b.card, name: letters(e.target.value) } })} /></Field>
                    <Field label="Expiry" error={errs.exp}><input className="input" placeholder="MM/YY" maxLength={5} value={b.card.exp} onChange={(e) => set({ card: { ...b.card, exp: digits(e.target.value, 4).replace(/^(\d{2})(\d)/, '$1/$2') } })} /></Field>
                    <Field label="CVV" error={errs.cvv}><PasswordInput icon={false} label="CVV" inputMode="numeric" autoComplete="off" invalid={errs.cvv} maxLength={3} value={b.card.cvv} onChange={(e) => set({ card: { ...b.card, cvv: digits(e.target.value, 3) } })} /></Field>
                  </div>
                )}
                {b.method === 'Net Banking' && <Field label="Select your bank"><select className="select">{['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank'].map((x) => <option key={x}>{x}</option>)}</select></Field>}
                <label className="check mt-24"><input type="checkbox" checked={b.agree} onChange={(e) => set({ agree: e.target.checked })} /> I agree to the <Link to="/policies/terms" target="_blank" className="gold">Terms</Link> and <Link to="/policies/cancellation" target="_blank" className="gold">Cancellation Policy</Link></label>
                {errs.agree && <div className="err">{errs.agree}</div>}
                <div className="notice mt-16 xs"><Lock size={14} /> Demo payment mode — no real money is charged.</div>
              </>
            )}

            <div className="row between mt-32" style={{ borderTop: '1px solid var(--border)', paddingTop: 20 }}>
              {step > 0 ? <button className="btn btn-light" onClick={back}><ArrowLeft size={16} /> Back</button> : <span />}
              {step < 5 ? (
                <button className="btn btn-primary" onClick={next} disabled={checking}>{checking ? <><Loader2 size={16} className="spin" /> Checking availability…</> : <>{step === 0 ? 'Check availability' : 'Continue'} <ArrowRight size={16} /></>}</button>
              ) : (
                <button className="btn btn-gold btn-lg" onClick={pay} disabled={paying}>{paying ? <><Loader2 size={18} className="spin" /> Processing…</> : <><Lock size={16} /> Pay {inr(payNow)} & Confirm</>}</button>
              )}
            </div>
          </div>
          <BillSummary b={b} bill={bill} />
        </div>
      </div>
      {checking && step === 0 && <LogoLoader text="Checking availability…" />}
      {saved && (
        <Celebration onDone={() => setSaved(null)} stages={[{ icon: '🎉', title: 'Coupon applied!', highlight: saved.saving > 0 ? `You save ${inr(saved.saving)}` : saved.code, text: `${saved.code} · ${saved.label}` }]} />
      )}
      {detail && (
        <ServiceModal service={detail} current={b.services.filter((s) => s.id === detail.id)} categoryId={b.categoryId} minDate={b.in} maxDate={b.out} guests={b.adults + b.children} nights={n}
          onClose={() => setDetail(null)} onConfirm={(lines) => saveService(detail.id, lines)} />
      )}
      <Modal open={!!tour} onClose={() => setTour(null)} title={`${tour?.cat.name}${tour?.room ? ` · Room ${tour.room.no}` : ''} — 360° Tour`} size="lg"
        footer={tour?.room?.available !== false && tour?.room ? <><button type="button" className="btn btn-light" onClick={() => setTour(null)}>Close</button><button type="button" className="btn btn-gold" onClick={() => { set({ roomNo: tour.room.no }); setTour(null); }}><Check size={15} /> Choose Room {tour.room.no}</button></> : undefined}>
        {tour && <RoomTour cat={tour.cat} room={tour.room} height={420} />}
      </Modal>
    </section>
  );
}

export function BookingSuccess() {
  const { id } = useParams();
  const { bookings, loading } = useStore();
  const bk = bookings.find((x) => x.id === id);
  if (!bk && loading) return <div className="container section center muted">Loading your booking…</div>;
  if (!bk) return <div className="container section"><p>Booking not found.</p></div>;
  return <SuccessCard bk={bk} />;
}

/** QR booking pass — encodes the Booking ID so reception can scan it at check-in. */
export function BookingQR({ code, size = 140 }) {
  const [src, setSrc] = useState('');
  useEffect(() => { QRCode.toDataURL(`ROYALSTAY:${code}`, { width: size * 2, margin: 1, color: { dark: '#092647', light: '#ffffff' } }).then(setSrc); }, [code, size]);
  return src ? <img src={src} alt={`QR code for ${code}`} width={size} height={size} style={{ borderRadius: 8, border: '1px solid var(--border)', background: '#fff' }} /> : null;
}

function SuccessCard({ bk }) {
  const hotel = useHotel();
  const { state } = useLocation();
  const [party, setParty] = useState(() => (state?.paid ? state : null));
  useEffect(() => { if (party) window.history.replaceState({ ...window.history.state, usr: null }, ''); }, [party]);
  const cat = getCategory(bk.categoryId);
  return (
    <section className="section">
      {party && (
        <PaymentSuccess amount={party.paid} method={party.method} bookingId={bk.id} onDone={() => setParty(null)} />
      )}
      <div className="container" style={{ maxWidth: 720 }}>
        <div className="card card-pad center">
          <h1 className="serif" style={{ fontSize: 28 }}>Your Booking</h1>
          <p className="muted">{bk.guest.name}, show these details at reception.</p>
          <div className="ticket mt-24">
            <div className="xs muted" style={{ letterSpacing: '.15em' }}>YOUR BOOKING ID</div>
            <div className="booking-id mt-8">{bk.id}</div>
            <div className="row mt-16" style={{ justifyContent: 'center' }}><BookingQR code={bk.id} /></div>
            <div className="xs muted mt-8">Show this QR pass or Booking ID at reception during check-in</div>
          </div>
          <div className="grid g-2 mt-24" style={{ textAlign: 'left', gap: 12 }}>
            <dl className="kv"><dt>Room</dt><dd>{cat.name}{bk.roomNo ? ` · Room ${bk.roomNo}` : ''}</dd><dt>Booked on</dt><dd>{bookedOn(bk)}</dd><dt>Check-in</dt><dd>{fmtDate(bk.checkIn)}, {hotel.checkInTime}</dd><dt>Check-out</dt><dd>{fmtDate(bk.checkOut)}, {hotel.checkOutTime}</dd></dl>
            <dl className="kv"><dt>Total</dt><dd>{inr(bk.payment.total)}</dd><dt>Paid</dt><dd className="success-t">{inr(bk.payment.paid)} ({bk.payment.method})</dd><dt>Balance</dt><dd>{inr(bk.payment.total - bk.payment.paid)}</dd></dl>
          </div>
          <SendConfirmation bk={bk} />
          <div className="row mt-24 pass-actions">
            <button className="btn btn-light" onClick={() => (API_MODE ? openFile(`/bookings/${bk.id}/invoice.pdf`) : window.print())}><Download size={16} /> {API_MODE ? 'Download Invoice (PDF)' : 'Download'}</button>
            <Link to="/account" className="btn btn-primary">View My Bookings</Link>
            <Link to="/" className="btn btn-ghost">Back to Home</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
