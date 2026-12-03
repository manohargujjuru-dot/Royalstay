import { useEffect, useMemo, useReducer } from 'react';
import { StoreCtx as Ctx, useStore } from './storeContext';
import { ApiStoreProvider } from './ApiStore';
import { withPhotos, withServicePhoto } from '../utils/roomPhotos';
import { API_MODE } from '../api/client';
import { BOOKINGS, ROOMS, MONTHLY, COUPONS, SERVICE_REQUESTS, MAINTENANCE, HK_TASKS, USERS, SERVICES, CATEGORIES, NOTIFICATION_TEMPLATES, NOTIFICATION_LOG } from '../data/mock';
import { countFree, roomsToAssign } from '../utils/availability';
import { TODAY, genBookingId, getService, servicePrice, qtyLabel, calcBill, setCatalog } from '../utils/helpers';

/**
 * Single source of truth for the whole UI (simulates the shared booking engine + DB).
 * Online bookings, walk-ins, check-in/out, housekeeping and accounts all read/write here,
 * so availability stays in sync across the customer site and every dashboard.
 */
const KEY = 'royalstay-store-v4';
const now = () => { const d = new Date(); return `${TODAY} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Re-price seed bookings with the same billing engine used everywhere, so totals/paid/refunds are consistent. */
const priced = BOOKINGS.map((b) => {
  const total = calcBill({ categoryId: b.categoryId, checkIn: b.checkIn, checkOut: b.checkOut, services: b.services, coupon: b.coupon }).total;
  const fullyPaid = b.payment.paid >= b.payment.total;
  const paid = fullyPaid ? total : Math.min(b.payment.paid, total);
  const refunded = b.payment.refunded ? (b.payment.refunded >= b.payment.paid ? paid : Math.round(paid * 0.8)) : undefined;
  return { ...b, payment: { ...b.payment, total, paid, ...(refunded != null && { refunded }) } };
});

const seed = () => ({
  rooms: ROOMS,
  bookings: priced,
  serviceRequests: SERVICE_REQUESTS,
  maintenance: MAINTENANCE,
  hkTasks: HK_TASKS,
  users: USERS,
  services: SERVICES,
  categories: CATEGORIES,
  hotel: null,
  enquiries: [],
  coupons: Object.entries(COUPONS).map(([code, c]) => ({ code, ...c, active: true })),
  templates: NOTIFICATION_TEMPLATES,
  notifLog: NOTIFICATION_LOG,
  txns: priced.filter((b) => b.payment.paid > 0).flatMap((b) => {
    const t = [{ id: `TX-${b.id.slice(-4)}`, bookingId: b.id, guest: b.guest.name, amount: b.payment.paid, method: b.payment.method, type: 'Payment', date: b.createdAt, status: 'Verified' }];
    if (b.payment.refunded) t.push({ id: `RF-${b.id.slice(-4)}`, bookingId: b.id, guest: b.guest.name, amount: b.payment.refunded, method: b.payment.method, type: 'Refund', date: b.checkIn, status: 'Processed' });
    return t;
  }),
  audit: [
    { time: '2026-11-25 09:12', user: 'Arjun Rao', action: 'Login', detail: 'Super Admin signed in' },
    { time: '2026-11-25 08:47', user: 'System', action: 'Payment', detail: 'RS-2026-1002 paid ₹40,316 via Card' },
  ],
});

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.rooms && s.bookings) return s;
  } catch { /* ignore */ }
  return seed();
}

const roomPatch = (rooms, no, status) => rooms.map((r) => (r.no === no ? { ...r, status } : r));
const bPatch = (bookings, id, fn) => bookings.map((b) => (b.id === id ? { ...b, ...fn(b) } : b));
const log = (s, user, action, detail) => ({ ...s, audit: [{ time: now(), user, action, detail }, ...s.audit].slice(0, 200) });
const notify = (s, to, event, channel = 'WhatsApp') => ({ ...s, notifLog: [{ id: Date.now() + Math.random(), to, event, channel, time: now(), status: 'Delivered' }, ...s.notifLog].slice(0, 100) });

function reducer(s, { type, p, by = 'System' }) {
  switch (type) {
    case 'RESET': return seed();
    case 'CONTACT': return { ...s, enquiries: [{ ...p, id: Date.now(), handled: false, time: now() }, ...(s.enquiries || [])] };
    case 'ENQUIRY_DONE': return { ...s, enquiries: s.enquiries.map((m) => (m.id === p.id ? { ...m, handled: true } : m)) };
    case 'UPDATE_HOTEL': return log({ ...s, hotel: { ...s.hotel, ...p } }, by, 'Settings', 'Hotel settings updated');
    case 'DELETE_COUPON': return log({ ...s, coupons: s.coupons.filter((c) => c.code !== p.code) }, by, 'Coupon', `${p.code} deleted`);
    case 'SAVE_COUPON': { const { original, ...c } = p; return log({ ...s, coupons: [...s.coupons.filter((x) => x.code !== c.code && x.code !== original), c] }, by, 'Coupon', `${c.code} saved`); }
    case 'CREATE_BOOKING': {
      let n = { ...s, bookings: [p, ...s.bookings] };
      if (p.payment.paid > 0) n.txns = [{ id: `TX-${p.id.slice(-4)}`, bookingId: p.id, guest: p.guest.name, amount: p.payment.paid, method: p.payment.method, type: 'Payment', date: TODAY, status: p.channel === 'Online' ? 'Verified' : 'Pending' }, ...s.txns];
      if (p.roomNo && p.checkIn <= TODAY) n.rooms = roomPatch(n.rooms, p.roomNo, 'Reserved');
      const reqs = p.services.filter((x) => getService(x.id)).map((x, i) => ({ id: `SR-${600 + s.serviceRequests.length + i}`, bookingId: p.id, serviceId: x.id, guest: p.guest.name, room: p.roomNo || '—', schedule: `${x.date || p.checkIn} ${x.time || ''}`.trim(), details: x.option ? `${x.option} ${qtyLabel(x)}` : `Qty ${x.qty}`, assignedTo: '', status: 'Pending', charge: servicePrice(x.id, p.categoryId, x.option) * x.qty }));
      n.serviceRequests = [...reqs, ...n.serviceRequests];
      n = notify(n, p.guest.name, 'Booking Confirmation', 'WhatsApp');
      return log(n, by, 'Booking', `${p.id} created (${p.channel})`);
    }
    case 'UPDATE_BOOKING': return log({ ...s, bookings: bPatch(s.bookings, p.id, () => p.patch) }, by, 'Modify', `${p.id} updated`);
    case 'CANCEL_BOOKING': {
      const b = s.bookings.find((x) => x.id === p.id);
      let n = { ...s, bookings: bPatch(s.bookings, p.id, (x) => ({ status: 'Cancelled', payment: { ...x.payment, refunded: p.refund || 0 } })) };
      if (b?.roomNo) n.rooms = roomPatch(n.rooms, b.roomNo, 'Available');
      if (p.refund) n.txns = [{ id: `RF-${p.id.slice(-4)}`, bookingId: p.id, guest: b.guest.name, amount: p.refund, method: b.payment.method, type: 'Refund', date: TODAY, status: 'Processed' }, ...n.txns];
      n = notify(n, b.guest.name, 'Booking Cancellation', 'Email');
      return log(n, by, 'Cancellation', `${p.id} cancelled, refund ₹${p.refund || 0}`);
    }
    case 'VERIFY_KYC': return log({ ...s, bookings: bPatch(s.bookings, p.id, (b) => ({ kyc: { ...b.kyc, status: p.status } })) }, by, 'KYC', `${p.id} KYC ${p.status}`);
    case 'CHECK_IN': {
      let n = { ...s, bookings: bPatch(s.bookings, p.id, () => ({ status: 'Checked-in', roomNo: p.roomNo, checkedInAt: now() })), rooms: roomPatch(s.rooms, p.roomNo, 'Occupied') };
      n.serviceRequests = n.serviceRequests.map((r) => (r.bookingId === p.id ? { ...r, room: p.roomNo } : r));
      n = notify(n, s.bookings.find((b) => b.id === p.id).guest.name, 'Check-in Confirmation');
      return log(n, by, 'Check-in', `${p.id} → Room ${p.roomNo}`);
    }
    case 'CHECK_OUT': {
      const b = s.bookings.find((x) => x.id === p.id);
      let n = {
        ...s,
        bookings: bPatch(s.bookings, p.id, (x) => ({ status: 'Checked-out', checkedOutAt: now(), payment: { ...x.payment, total: p.total, paid: x.payment.paid + p.collected } })),
        rooms: roomPatch(s.rooms, b.roomNo, 'Cleaning'),
        hkTasks: [{ room: b.roomNo, type: 'Checkout Clean', assignedTo: '', status: 'Pending', since: now().slice(11) }, ...s.hkTasks.filter((t) => t.room !== b.roomNo)],
      };
      if (p.collected > 0) n.txns = [{ id: `TX-${Date.now().toString().slice(-5)}`, bookingId: p.id, guest: b.guest.name, amount: p.collected, method: p.method, type: 'Payment', date: TODAY, status: 'Verified' }, ...n.txns];
      n = notify(n, b.guest.name, 'Check-out & Invoice', 'Email');
      return log(n, by, 'Check-out', `${p.id} – Room ${b.roomNo} → Cleaning Required`);
    }
    case 'ADD_PAYMENT': {
      const b = s.bookings.find((x) => x.id === p.id);
      const n = { ...s, bookings: bPatch(s.bookings, p.id, (x) => ({ payment: { ...x.payment, paid: x.payment.paid + p.amount, method: p.method } })), txns: [{ id: `TX-${Date.now().toString().slice(-5)}`, bookingId: p.id, guest: b.guest.name, amount: p.amount, method: p.method, type: 'Payment', date: TODAY, status: 'Verified' }, ...s.txns] };
      return log(notify(n, b.guest.name, 'Payment Confirmation', 'SMS'), by, 'Payment', `${p.id} ₹${p.amount} via ${p.method}`);
    }
    case 'VERIFY_TXN': return log({ ...s, txns: s.txns.map((t) => (t.id === p.id ? { ...t, status: 'Verified' } : t)) }, by, 'Payment', `${p.id} verified`);
    case 'REFUND': {
      const b = s.bookings.find((x) => x.id === p.id);
      const n = { ...s, bookings: bPatch(s.bookings, p.id, (x) => ({ payment: { ...x.payment, refunded: (x.payment.refunded || 0) + p.amount } })), txns: [{ id: `RF-${Date.now().toString().slice(-5)}`, bookingId: p.id, guest: b.guest.name, amount: p.amount, method: b.payment.method, type: 'Refund', date: TODAY, status: 'Processed' }, ...s.txns] };
      return log(n, by, 'Refund', `${p.id} refunded ₹${p.amount}`);
    }
    case 'ROOM_PANO': return log({ ...s, rooms: s.rooms.map((r) => (r.no === p.no ? { ...r, pano: p.pano || '' } : r)) }, by, 'Room', `Room ${p.no} 360° view ${p.pano ? 'set' : 'removed'}`);
    case 'ROOM_STATUS': return log({ ...s, rooms: roomPatch(s.rooms, p.no, p.status) }, by, 'Room Status', `Room ${p.no} → ${p.status}`);
    case 'ADD_ROOM': return log({ ...s, rooms: [...s.rooms, p].sort((a, b) => a.no.localeCompare(b.no)) }, by, 'Room', `Room ${p.no} added`);
    case 'DELETE_ROOM': return log({ ...s, rooms: s.rooms.filter((r) => r.no !== p.no) }, by, 'Room', `Room ${p.no} removed`);
    case 'DELETE_CATEGORY': return log({ ...s, categories: s.categories.filter((c) => c.id !== p.id) }, by, 'Category', `${p.name} deleted`);
    case 'UPSERT_CATEGORY': {
      p = withPhotos(p);
      const exists = s.categories.some((c) => c.id === p.id);
      return log({ ...s, categories: exists ? s.categories.map((c) => (c.id === p.id ? p : c)) : [...s.categories, p] }, by, 'Category', `${p.name} saved`);
    }
    case 'HK_ASSIGN': return { ...s, hkTasks: s.hkTasks.map((t) => (t.room === p.room ? { ...t, assignedTo: p.staff, status: t.status === 'Pending' ? 'In Progress' : t.status } : t)) };
    case 'HK_STATUS': return { ...s, hkTasks: s.hkTasks.map((t) => (t.room === p.room ? { ...t, status: p.status } : t)) };
    case 'HK_INSPECT': return log({ ...s, hkTasks: s.hkTasks.filter((t) => t.room !== p.room), rooms: roomPatch(s.rooms, p.room, 'Available') }, by, 'Housekeeping', `Room ${p.room} inspected → Available`);
    case 'MT_REPORT': return log({ ...s, maintenance: [{ id: `MT-${33 + s.maintenance.length}`, date: TODAY, status: 'Open', ...p }, ...s.maintenance], rooms: p.block ? roomPatch(s.rooms, p.room, 'Maintenance') : s.rooms }, by, 'Maintenance', `Room ${p.room}: ${p.issue}`);
    case 'MT_RESOLVE': {
      const m = s.maintenance.find((x) => x.id === p.id);
      return log({ ...s, maintenance: s.maintenance.map((x) => (x.id === p.id ? { ...x, status: 'Resolved' } : x)), rooms: roomPatch(s.rooms, m.room, 'Cleaning'), hkTasks: [{ room: m.room, type: 'Post-maintenance Inspection', assignedTo: '', status: 'Pending', since: now().slice(11) }, ...s.hkTasks] }, by, 'Maintenance', `${p.id} resolved`);
    }
    case 'SR_UPDATE': return log({ ...s, serviceRequests: s.serviceRequests.map((r) => (r.id === p.id ? { ...r, ...p.patch } : r)) }, by, 'Service', `${p.id} updated`);
    case 'SR_ADD': return { ...s, serviceRequests: [{ id: `SR-${700 + s.serviceRequests.length}`, status: 'Pending', assignedTo: '', ...p }, ...s.serviceRequests] };
    case 'UPSERT_SERVICE': {
      p = withServicePhoto(p);
      const exists = s.services.some((x) => x.id === p.id);
      return log({ ...s, services: exists ? s.services.map((x) => (x.id === p.id ? p : x)) : [...s.services, p] }, by, 'Service', `${p.name} saved`);
    }
    case 'UPSERT_USER': {
      const exists = s.users.some((x) => x.id === p.id);
      return log({ ...s, users: exists ? s.users.map((x) => (x.id === p.id ? p : x)) : [...s.users, p] }, by, 'User', `${p.name} (${p.role}) saved`);
    }
    case 'TOGGLE_TEMPLATE': return { ...s, templates: s.templates.map((t) => (t.id === p.id ? { ...t, [p.ch]: !t[p.ch] } : t)) };
    case 'SEND_NOTIF': return notify(s, p.to, p.event, p.channel);
    default: return s;
  }
}

/** Offline demo store (VITE_USE_MOCK=true). */
function MockStoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)); }, [state]);

  const api = useMemo(() => {
    const active = (b) => !['Cancelled', 'Checked-out', 'Expired'].includes(b.status);
    const held = (categoryId, skipId) => state.bookings.filter((b) => b.id !== skipId && b.categoryId === categoryId && active(b));
    const ofCategory = (categoryId) => state.rooms.filter((r) => r.categoryId === categoryId);
    /** Rooms of a category that can be sold for the dates. */
    const availableCount = (categoryId, checkIn, checkOut, excludeId) => countFree(ofCategory(categoryId), held(categoryId, excludeId), checkIn, checkOut);
    /** Physical rooms free to be assigned at check-in / walk-in. */
    const assignableRooms = (categoryId, checkIn, checkOut, bookingId) =>
      roomsToAssign(ofCategory(categoryId), held(categoryId, bookingId), checkIn, checkOut, state.bookings.find((b) => b.id === bookingId)?.roomNo);
    const createBooking = (data, by) => {
      const id = genBookingId(state.bookings);
      dispatch({ type: 'CREATE_BOOKING', p: { ...data, id, createdAt: TODAY, bookedAt: now(), status: 'Confirmed' }, by });
      return id;
    };
    setCatalog({ categories: state.categories, services: state.services, coupons: Object.fromEntries(state.coupons.map((c) => [c.code, c.active ? c : null])) });
    return { ...state, monthly: MONTHLY, live: false, loading: false, apiMode: false, refresh: async () => {}, dispatch, availableCount, assignableRooms, createBooking, act: (type, p, by) => { dispatch({ type, p, by }); return true; } };
  }, [state]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** Real backend in API mode, offline demo data in mock mode — same interface for every page. */
export function HotelStoreProvider({ children }) {
  return API_MODE ? <ApiStoreProvider>{children}</ApiStoreProvider> : <MockStoreProvider>{children}</MockStoreProvider>;
}

export { useStore };
