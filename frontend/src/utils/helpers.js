import { CATEGORIES, SERVICES, COUPONS, TAX_RATE } from '../data/mock';

import { API_MODE } from '../api/client';

// Live date in API mode; the offline demo data is anchored to 25 Nov 2026.
export const TODAY = API_MODE ? new Date().toLocaleDateString('en-CA') : '2026-11-25';
/** A confirmed booking whose check-out date has passed: the guest never arrived, so it can only be cancelled (the server refuses check-in). */
export const stayEnded = (b) => !!b && b.status === 'Confirmed' && b.checkOut <= TODAY;
/** A confirmed booking whose arrival date is still ahead: the server refuses early check-in. */
export const arrivesLater = (b) => !!b && b.status === 'Confirmed' && b.checkIn > TODAY;
/** Check-in is possible today: confirmed, arrival date reached, stay not over. */
export const canCheckInNow = (b) => !!b && b.status === 'Confirmed' && b.checkIn <= TODAY && b.checkOut > TODAY;
export const TODAY_LABEL = new Date(`${TODAY}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

export const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
export const inrShort = (n) => (n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(1)}K` : inr(n));

export const nights = (a, b) => {
  if (!a || !b) return 0;
  const d = (new Date(b) - new Date(a)) / 86400000;
  return d > 0 ? Math.round(d) : 0;
};
export const addDays = (iso, n) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Dates read Month-Day-Year everywhere, e.g. "Dec 02, 2026". Calendar dates are taken as written (no time-zone shift). */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateParts = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (m) return [Number(m[1]), Number(m[2]) - 1, m[3]];
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : [d.getFullYear(), d.getMonth(), String(d.getDate()).padStart(2, '0')];
};
export const fmtDate = (iso) => { const p = iso && dateParts(iso); return p ? `${MONTHS[p[1]]} ${p[2]}, ${p[0]}` : iso || '—'; };
/** "Dec 02, 2026 · 10:30" for timestamps; anything that is not a date is shown as it is. */
export const fmtDateTime = (v) => { const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(String(v || '')); return m ? `${fmtDate(m[1])} · ${m[2]}` : v || '—'; };
/** When the booking was made: "Dec 02, 2026 · 10:30" (date only for old records without a time). */
export const bookedOn = (bk) => (bk?.bookedAt ? fmtDateTime(bk.bookedAt) : fmtDate(bk?.createdAt));
/** Short form for lists: "Dec 02 · 10:30". */
export const bookedShort = (bk) => { const t = /\d{2}:\d{2}$/.exec(bk?.bookedAt || ''); return `${fmtShort(bk?.createdAt)}${t ? ` · ${t[0]}` : ''}`; };
export const fmtShort = (iso) => { const p = iso && dateParts(iso); return p ? `${MONTHS[p[1]]} ${p[2]}` : iso || '—'; };
export const overlaps = (aIn, aOut, bIn, bOut) => aIn < bOut && bIn < aOut;

/** Why a stay cannot be booked: the nights that are full, and the next dates of the same length that are free. */
export function stayGaps(availableCount, categoryId, checkIn, checkOut) {
  const n = nights(checkIn, checkOut);
  const full = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(checkIn, i);
    if (availableCount(categoryId, d, addDays(d, 1)) < 1) full.push(d);
  }
  let next = null;
  for (let i = 1; n > 0 && i <= 60 && !next; i++) {
    const d = addDays(checkIn, i);
    if (availableCount(categoryId, d, addDays(d, n)) > 0) next = { in: d, out: addDays(d, n) };
  }
  return { full, next };
}

/** Live catalogue: starts with the offline demo data, replaced by server data in API mode. */
const catalog = { categories: CATEGORIES, services: SERVICES, coupons: { ...COUPONS } };
export const setCatalog = (patch) => {
  if (patch.categories) catalog.categories = patch.categories;
  if (patch.services) catalog.services = patch.services;
  if (patch.coupons) catalog.coupons = { ...catalog.coupons, ...patch.coupons };
};
export const getCategory = (id) => catalog.categories.find((c) => c.id === id);
export const getService = (id) => catalog.services.find((s) => s.id === id);
/** Price of one unit of a service for a room category (the extra bed rate is set per category). */
export const servicePrice = (id, categoryId, option) => (option && getService(id)?.options?.find((o) => o.label === option)?.price)
  || (id === 'extrabed' && getCategory(categoryId)?.extraBed) || getService(id)?.price || 0;
/** "Cab / Taxi — Up to 20 km" */
export const serviceLabel = (line) => `${getService(line.id)?.name || line.id}${line.option ? ` — ${line.option}` : ''}`;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** "3 people", "2 days", "9 plates", "12 km", "× 4" — follows the service's booking rule (utils/serviceRules). */
export const qtyLabel = (line) => {
  const svc = getService(line.id);
  if (svc?.options?.find((o) => o.label === line.option)?.perKm) return `${line.qty} km`;
  switch (svc?.qtyRule) {
    case 'per_person': return many(line.qty, 'person', 'people');
    case 'per_day': return many(line.qty, line.id === 'candle' ? 'evening' : 'day');
    case 'per_person_night': return many(line.qty, 'plate');
    case 'per_night': return many(line.qty, 'night');
    case 'once': return 'once';
    default: return `× ${line.qty}`;
  }
};
/** What the price line under a service card says: rate-list services start "from" their cheapest fixed entry. */
export const priceFrom = (s) => {
  const fixed = (s.options || []).filter((o) => !o.perKm).map((o) => o.price);
  const byRule = { once: 'per trip', per_day: s.id === 'candle' ? 'per evening' : 'per day', per_person_night: 'per person / night', per_person: 'per person' }[s.qtyRule];
  return fixed.length ? { amount: Math.min(...fixed), prefix: 'from ', unit: s.id === 'cab' ? 'by distance' : byRule || 'per item' } : { amount: s.price, prefix: '', unit: s.unit };
};
export const getCoupon = (code) => (code ? catalog.coupons[code] : undefined);
export const initials = (name = '') => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

/** Full price breakdown – used identically by online booking, walk-in and check-out. */
export function calcBill({ categoryId, checkIn, checkOut, services = [], coupon, couponTerms, extraDiscount = 0 }) {
  const cat = getCategory(categoryId);
  const n = nights(checkIn, checkOut);
  const room = cat ? cat.rate * n : 0;
  const svc = services.reduce((s, x) => s + (x.price ?? servicePrice(x.id, categoryId, x.option)) * (x.qty || 1), 0);
  let discount = 0;
  // an existing booking keeps the coupon terms it was made with (couponTerms); a new one uses today's coupon
  const c = coupon && (couponTerms ? { ...couponTerms, active: true } : catalog.coupons[coupon]);
  // same rule as the server (backend/app/services/pricing.py): a switched-off coupon gives nothing, a flat one never exceeds the room charge
  if (c && c.active !== false && (!c.category || c.category === categoryId)) discount = c.type === 'percent' ? Math.round((room * c.value) / 100) : Math.min(c.value, room);
  discount += Number(extraDiscount) || 0;
  const taxable = Math.max(0, room + svc - discount);
  const tax = Math.round(taxable * TAX_RATE);
  return { nights: n, room, svc, discount, tax, total: taxable + tax, rate: cat?.rate || 0 };
}

export const genBookingId = (existing) => {
  const max = existing.reduce((m, b) => Math.max(m, Number(b.id.split('-')[2]) || 0), 1000);
  return `RS-2026-${max + 1}`;
};

export const statusTone = (s) =>
  ({
    Available: 'b-green', Occupied: 'b-navy', Reserved: 'b-blue', Cleaning: 'b-amber', 'Cleaning Required': 'b-amber', Maintenance: 'b-red', Blocked: 'b-gray',
    Confirmed: 'b-blue', 'Checked-in': 'b-green', 'Checked-out': 'b-gray', Cancelled: 'b-red', Pending: 'b-amber',
    Paid: 'b-green', Partial: 'b-amber', Unpaid: 'b-red', Refunded: 'b-purple',
    Verified: 'b-green', Rejected: 'b-red', 'In Progress': 'b-blue', Completed: 'b-green', Open: 'b-amber',
    Active: 'b-green', Inactive: 'b-gray', Delivered: 'b-green', Failed: 'b-red', Demo: 'b-amber', Online: 'b-gold', 'Walk-in': 'b-purple',
    High: 'b-red', Medium: 'b-amber', Low: 'b-gray',
  }[s] || 'b-gray');

export const payStatus = (p) => {
  if (p.refunded) return 'Refunded';
  if (p.paid >= p.total) return 'Paid';
  if (p.paid > 0) return 'Partial';
  return 'Unpaid';
};

/** One child more than the room is meant for is accepted (an extra bed is suggested). Same rule on the server. */
export const EXTRA_CHILDREN = 1;
/** Most guests one booking can hold: the biggest active room type (plus the extra child an extra bed allows). */
export const guestLimits = (cats = []) => {
  const live = cats.filter((c) => (c.status || 'Active') === 'Active');
  if (!live.length) return { adults: 4, children: 2 + EXTRA_CHILDREN };
  return { adults: Math.max(...live.map((c) => c.adults || 1)), children: Math.max(...live.map((c) => c.children || 0)) + EXTRA_CHILDREN };
};
export const roomFits = (cat, adults, children) => cat.adults >= adults && cat.children + EXTRA_CHILDREN >= children;
