import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StoreCtx } from './storeContext';
import { useAuth } from './AuthContext';
import { useToast } from '../components/ui';
import { api, connectLive } from '../api/client';
import { armGate } from '../api/actionGate';
import { setCatalog } from '../utils/helpers';
import { countFree, roomsToAssign } from '../utils/availability';
import { withPhotos, withServicePhoto } from '../utils/roomPhotos';

/**
 * Store backed by the FastAPI server. Exposes exactly the same interface as the offline
 * demo store, so every page works unchanged. Staff dashboards stay in sync in real time
 * through a WebSocket: any change made anywhere (website, reception, housekeeping…) reloads data.
 */
const EMPTY = { rooms: [], bookings: [], blocks: [], serviceRequests: [], maintenance: [], hkTasks: [], users: [], services: [], categories: [], templates: [], enquiries: [], notifLog: [], txns: [], audit: [], coupons: [], monthly: [], hotel: null };
const STAFF = ['super_admin', 'admin', 'receptionist', 'housekeeping', 'service', 'accounts'];
const can = (role, roles) => roles.includes(role);
const HOLDS = ['Confirmed', 'Checked-in', 'Pending'];
// Which datasets to refresh for each real-time event kind (unknown kinds → full reload)
const LIVE_SCOPE = {
  rooms: ['rooms', 'blocks', 'hkTasks', 'maintenance', 'summary'],
  housekeeping: ['hkTasks', 'rooms', 'maintenance', 'blocks'],
  bookings: ['bookings', 'blocks', 'rooms', 'serviceRequests', 'txns', 'summary', 'notifLog'],
  payments: ['txns', 'bookings', 'summary'],
  services: ['serviceRequests'],
  inventory: ['categories', 'services', 'rooms', 'blocks'],
  notifications: ['notifLog', 'enquiries'],
};

export function ApiStoreProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [state, setState] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const lastAction = useRef(0);
  const role = user?.role;
  const isStaff = can(role, STAFF);

  /** Load everything, or only `only` (array of state keys) for targeted real-time refreshes. */
  const load = useCallback(async (only) => {
    const jobs = {
      categories: () => api.get('/categories'),
      services: () => api.get('/services'),
      hotel: () => api.get('/hotel'),
      blocks: () => api.get('/availability/blocks'),
    };
    if (role === 'customer') jobs.bookings = () => api.get('/bookings');
    if (isStaff) {
      jobs.rooms = () => api.get('/rooms');
      jobs.users = () => api.get(role === 'super_admin' ? '/users' : '/users/staff');
      jobs.notifLog = () => api.get('/notifications/log');
      jobs.coupons = () => api.get('/coupons');
      jobs.summary = () => api.get('/dashboard/summary');
      if (can(role, ['super_admin', 'admin', 'receptionist', 'accounts'])) jobs.bookings = () => api.get('/bookings');
      if (can(role, ['super_admin', 'admin', 'receptionist', 'service', 'accounts'])) jobs.serviceRequests = () => api.get('/service-requests');
      if (can(role, ['super_admin', 'admin', 'receptionist', 'housekeeping'])) { jobs.hkTasks = () => api.get('/housekeeping/tasks'); jobs.maintenance = () => api.get('/maintenance'); }
      if (can(role, ['super_admin', 'admin', 'receptionist', 'accounts'])) jobs.txns = () => api.get('/payments/transactions');
      if (can(role, ['super_admin', 'admin'])) { jobs.templates = () => api.get('/notifications/templates'); jobs.enquiries = () => api.get('/contact-messages'); }
      if (role === 'super_admin') jobs.audit = () => api.get('/audit');
    }
    if (Array.isArray(only)) Object.keys(jobs).forEach((k) => { if (!only.includes(k)) delete jobs[k]; });
    const keys = Object.keys(jobs);
    const results = await Promise.allSettled(Object.values(jobs).map((run) => run()));
    const next = {};
    results.forEach((r, i) => { if (r.status === 'fulfilled') next[keys[i]] = r.value; });
    if (next.blocks) {
      if (!next.rooms) next.rooms = next.blocks.rooms;
      next.blocks = next.blocks.bookings;
    }
    if (next.summary) { next.monthly = next.summary.monthly; next.summary = next.summary; }
    if (next.categories) next.categories = next.categories.map(withPhotos);
    if (next.services) next.services = next.services.map(withServicePhoto);
    if (next.categories || next.services || next.coupons) {
      setCatalog({ categories: next.categories, services: next.services, coupons: next.coupons && Object.fromEntries(next.coupons.map((c) => [c.code, c])) });
    }
    setState((s) => ({ ...s, ...next, ...(role === 'customer' || !role ? { rooms: next.rooms || s.rooms } : {}) }));
    setLoading(false);
    const failed = results.find((r) => r.status === 'rejected' && r.reason?.status === 0);
    // the silent availability poll must not repeat an error message every few seconds
    if (failed && !(only?.length === 1 && only[0] === 'blocks')) toast(failed.reason.message, 'error');
  }, [role, isStaff, toast]);

  useEffect(() => { setState(EMPTY); setLoading(true); load(); }, [load, user?.id]);

  // Customers have no live channel: re-read availability regularly and whenever they return to the tab
  useEffect(() => {
    if (isStaff) return undefined;
    const refresh = () => { if (document.visibilityState === 'visible') load(['blocks']); };
    const t = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(t); window.removeEventListener('focus', refresh); };
  }, [isStaff, load]);

  // Real-time sync for staff (debounced reload + live activity toasts)
  useEffect(() => {
    if (!isStaff) return undefined;
    let t;
    // events often arrive in bursts (booking, then its notifications): refresh everything they touched
    let pending = new Set();
    let everything = false;
    const close = connectLive((evt) => {
      clearTimeout(t);
      const only = LIVE_SCOPE[evt.kind];
      if (only) only.forEach((k) => pending.add(k));
      else everything = true;
      t = setTimeout(() => {
        const keys = everything ? undefined : [...pending];
        pending = new Set();
        everything = false;
        load(keys);
      }, 150);
      if (evt.kind === 'reset') toast('Demo data was reset', 'info');
      else if (evt.message && Date.now() - lastAction.current > 3000) toast({ title: 'Live update', message: evt.message, type: 'info' });
    }, setLive);
    return () => { clearTimeout(t); close(); };
  }, [isStaff, load, toast, user?.id]);

  const value = useMemo(() => {
    const occupying = state.bookings.length && isStaff ? state.bookings.filter((b) => HOLDS.includes(b.status)) : state.blocks;

    const ofCategory = (list, categoryId) => list.filter((x) => x.categoryId === categoryId);
    const availableCount = (categoryId, checkIn, checkOut, excludeId) => {
      // public availability blocks carry no id, so only compare ids when a booking is really being excluded
      const held = ofCategory(occupying, categoryId).filter((b) => !excludeId || b.id !== excludeId);
      return countFree(ofCategory(state.rooms, categoryId), held, checkIn, checkOut);
    };
    const assignableRooms = (categoryId, checkIn, checkOut, bookingId) => {
      const own = state.bookings.find((b) => b.id === bookingId);
      const held = ofCategory(state.bookings, categoryId).filter((b) => b.id !== bookingId && HOLDS.includes(b.status));
      return roomsToAssign(ofCategory(state.rooms, categoryId), held, checkIn, checkOut, own?.roomNo);
    };

    /** Online: create (Pending) → upload KYC → pay via gateway → Confirmed. Walk-in: create → upload KYC. */
    const createBooking = async (d) => {
      lastAction.current = Date.now();
      const online = d.channel !== 'Walk-in';
      const body = {
        categoryId: d.categoryId, checkIn: d.checkIn, checkOut: d.checkOut, adults: d.adults, children: d.children, roomNo: d.roomNo || null,
        guest: { name: d.guest.name, email: d.guest.email || '', phone: d.guest.phone, gender: d.guest.gender || '', age: d.guest.age ? Number(d.guest.age) : null, address: d.guest.address || '' },
        additionalGuests: (d.additionalGuests || []).filter((g) => g.name).map((g) => ({ name: g.name, age: g.age ? Number(g.age) : null, gender: g.gender, contact: g.contact || '', address: g.address || '' })),
        services: d.services.map((s) => ({ id: s.id, qty: s.qty, option: s.option || '', date: s.date || null, time: s.time || '' })),
        coupon: d.coupon || null, extraDiscount: Number(d.extraDiscount) || 0,
        kyc: { type: d.kyc.type, number: d.kyc.number, fromBooking: d.kyc.reuseFrom || null },
        payment: online ? { method: d.payment.method, mode: d.payMode || 'full' } : { method: d.payment.method, amount: d.payment.paid },
      };
      const { booking, order } = await api.post('/bookings', body);
      if (d.kyc.reuseFrom) await api.post(`/bookings/${booking.id}/kyc/reuse`, { fromBooking: d.kyc.reuseFrom });
      else if (d.kyc.fileObj) await api.upload(`/bookings/${booking.id}/kyc`, d.kyc.fileObj);
      if (order) {
        if (order.provider !== 'mock') throw new Error('Live payment gateway checkout is not configured in this build.');
        await api.post(`/bookings/${booking.id}/payments/confirm`, { orderId: order.orderId, paymentId: `pay_${Date.now()}`, signature: 'mock' });
      }
      await load();
      return booking.id;
    };

    const find = (list, id) => list.find((x) => x.id === id);
    const routes = {
      RESET: () => api.post('/admin/reset-demo'),
      UPDATE_HOTEL: (p) => api.put('/hotel', p),
      SAVE_COUPON: ({ original, ...p }) => (original ? api.put(`/coupons/${original}`, p) : api.post('/coupons', p)),
      DELETE_COUPON: (p) => api.del(`/coupons/${p.code}`),
      CONTACT: (p) => api.post('/contact', p),
      ENQUIRY_DONE: (p) => api.post(`/contact-messages/${p.id}/handled`),
      UPDATE_BOOKING: (p) => api.patch(`/bookings/${p.id}`, { checkIn: p.patch.checkIn, checkOut: p.patch.checkOut, categoryId: p.patch.categoryId, adults: p.patch.adults, children: p.patch.children }),
      CANCEL_BOOKING: (p) => api.post(`/bookings/${p.id}/cancel`),
      VERIFY_KYC: (p) => api.post(`/bookings/${p.id}/kyc/verify`, { status: p.status }),
      CHECK_IN: (p) => api.post(`/bookings/${p.id}/check-in`, { roomNo: p.roomNo }),
      CHECK_OUT: (p) => api.post(`/bookings/${p.id}/check-out`, { method: p.method }),
      ADD_PAYMENT: (p) => api.post(`/bookings/${p.id}/payments`, { amount: Number(p.amount), method: p.method }),
      VERIFY_TXN: (p) => api.post(`/payments/transactions/${p.id}/verify`),
      REFUND: (p) => api.post(`/bookings/${p.id}/refunds`, { amount: Number(p.amount), reason: p.reason || 'Manual refund' }),
      ROOM_STATUS: (p) => api.patch(`/rooms/${p.no}`, { status: p.status }),
      ROOM_PANO: (p) => api.put(`/rooms/${p.no}/pano`, { pano: p.pano || '' }),
      ADD_ROOM: (p) => api.post('/rooms', { no: p.no, categoryId: p.categoryId, status: p.status }),
      DELETE_ROOM: (p) => api.del(`/rooms/${p.no}`),
      DELETE_CATEGORY: (p) => api.del(`/categories/${p.id}`),
      UPSERT_CATEGORY: (p) => (find(state.categories, p.id) ? api.put(`/categories/${p.id}`, p) : api.post('/categories', p)),
      HK_ASSIGN: (p) => api.post(`/housekeeping/tasks/${p.room}/assign`, { staff: p.staff || '' }),
      HK_STATUS: (p) => api.post(`/housekeeping/tasks/${p.room}/status`, { status: p.status }),
      HK_INSPECT: (p) => api.post(`/housekeeping/tasks/${p.room}/inspect`),
      MT_REPORT: (p) => api.post('/maintenance', { room: p.room, issue: p.issue, priority: p.priority, block: p.block }),
      MT_RESOLVE: (p) => api.post(`/maintenance/${find(state.maintenance, p.id)?.pk}/resolve`),
      SR_UPDATE: (p) => api.patch(`/service-requests/${find(state.serviceRequests, p.id)?.pk}`, p.patch),
      SR_ADD: (p) => api.post('/service-requests', { option: p.option || '', qty: p.qty || 1, bookingId: p.bookingId, serviceId: p.serviceId, schedule: p.schedule, details: p.details, charge: p.charge, assignedTo: role === 'service' ? p.assignedTo || '' : '', status: p.status || 'Pending' }),
      UPSERT_SERVICE: (p) => (find(state.services, p.id) ? api.put(`/services/${p.id}`, p) : api.post('/services', p)),
      UPSERT_USER: async (p) => {
        const body = { name: p.name, email: p.email, phone: p.phone || '', role: p.role, status: p.status };
        const res = typeof p.id === 'number' ? await api.patch(`/users/${p.id}`, body) : await api.post('/users', body);
        if (res.tempPassword) toast(`Temporary password for ${res.email}: ${res.tempPassword}`, 'info');
        return res;
      },
      TOGGLE_TEMPLATE: (p) => api.patch(`/notifications/templates/${p.id}`, { ch: p.ch }),
      SEND_NOTIF: (p) => (p.bookingId ? api.post(`/payments/reminders/${p.bookingId}`) : api.post('/notifications/broadcast', { to: p.to, channel: p.channel, msg: p.msg || p.event })),
    };

    /** Apply the server's response immediately (instant UI), before the full background refresh. */
    const applyResult = (res) => {
      const bk = res?.booking || (res?.guest && res?.checkIn ? res : null);
      if (bk) setState((s) => ({ ...s, bookings: s.bookings.some((b) => b.id === bk.id) ? s.bookings.map((b) => (b.id === bk.id ? bk : b)) : [bk, ...s.bookings] }));
      if (res?.no && res?.categoryId) setState((s) => ({ ...s, rooms: s.rooms.map((r) => (r.no === res.no ? res : r)) }));
    };

    /** Returns a promise resolving to true/false. Errors are toasted here; success toasts in pages are gated on the result. */
    const act = (type, p) => {
      lastAction.current = Date.now();
      const run = routes[type];
      const promise = (async () => {
        if (!run) return false;
        try { applyResult(await run(p || {})); load(); return true; } catch (e) { toast(e.message, 'error'); return false; }
      })();
      armGate(promise);
      return promise;
    };

    return { ...state, loading, live, apiMode: true, refresh: load, availableCount, assignableRooms, createBooking, act, dispatch: () => {} };
  }, [state, loading, live, isStaff, load, toast, role]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
