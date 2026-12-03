import { useCallback, useEffect, useState } from 'react';
import { Plus, XCircle, Sparkles, Clock } from 'lucide-react';
import { Img, Badge, Modal, useToast } from './ui';
import ServiceModal from './ServiceModal';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/HotelStore';
import { API_MODE, api } from '../api/client';
import { inr, fmtDate, getService, servicePrice, priceFrom, qtyLabel, nights, TODAY } from '../utils/helpers';

/** Only upcoming reservations and guests in-house can add services; ended stays and past bookings cannot. */
export const canAddServices = (bk) => (bk.status === 'Confirmed' && bk.checkOut > TODAY) || (bk.status === 'Checked-in' && bk.checkOut >= TODAY);

const when = (schedule = '') => {
  const [d, t] = schedule.split(' ');
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${fmtDate(d)}${t ? `, ${t}` : ''}` : schedule || 'As requested';
};

/**
 * Services the guest added after booking: list, add and cancel (while not yet started).
 * Charges are billed at check-out, so the paid booking amount does not change.
 */
export default function BookingAddons({ bk, startOpen = false }) {
  const { user } = useAuth();
  const store = useStore();
  const toast = useToast();
  const [rows, setRows] = useState(API_MODE ? null : undefined);
  const [picking, setPicking] = useState(startOpen);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const editable = canAddServices(bk);
  const minDate = bk.checkIn > TODAY ? bk.checkIn : TODAY;

  const load = useCallback(() => {
    if (!API_MODE) return;
    api.get(`/bookings/${bk.id}/addons`).then(setRows).catch((e) => { setRows([]); toast(e.message, 'error'); });
  }, [bk.id, toast]);
  useEffect(load, [load]);

  const list = (API_MODE ? rows || [] : store.serviceRequests.filter((r) => r.bookingId === bk.id && r.extra)).filter((r) => r.status !== 'Cancelled');
  const total = list.reduce((s, r) => s + (r.charge || 0), 0);

  const add = async (lines) => {
    setBusy(true);
    try {
      for (const l of lines) {
        if (API_MODE) {
          await api.post(`/bookings/${bk.id}/addons`, { serviceId: l.id, option: l.option || '', qty: l.qty, date: l.date, time: l.time || '' });
        } else {
          store.act('SR_ADD', { bookingId: bk.id, serviceId: l.id, guest: bk.guest.name, room: bk.roomNo || '—', schedule: `${l.date} ${l.time || ''}`.trim(), details: l.option ? `${l.option} ${qtyLabel(l)}` : `Qty ${l.qty}`, charge: servicePrice(l.id, bk.categoryId, l.option) * l.qty, extra: true }, user.name);
        }
      }
      toast(`${detail.name} added to ${bk.id}. It will be billed at check-out.`);
      setDetail(null);
      setPicking(false);
      load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r) => {
    try {
      if (API_MODE) await api.post(`/bookings/${bk.id}/addons/${r.pk}/cancel`);
      else store.act('SR_UPDATE', { id: r.id, patch: { status: 'Cancelled' } }, user.name);
      toast(`${getService(r.serviceId)?.name || 'Service'} cancelled`);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="addons">
      <div className="addons-head">
        <div>
          <h4>Services added after booking</h4>
          <div className="xs muted">Billed at check-out{total > 0 && <> · <b className="navy">{inr(total)}</b> + taxes</>}</div>
        </div>
        {editable && <button type="button" className="btn btn-gold btn-sm" onClick={() => setPicking(true)}><Plus size={14} /> Add service</button>}
      </div>

      {rows === null && <div className="xs muted">Loading…</div>}
      {rows !== null && !list.length && (
        <div className="addons-empty">{editable ? 'Need a spa session, cab or laundry? Add it here and our team will arrange it.' : 'No services were added to this booking.'}</div>
      )}
      {list.map((r) => {
        const s = getService(r.serviceId);
        return (
          <div key={r.id} className="addon-line">
            <div className="addon-img"><Img src={s?.image} alt={s?.name} sizes="56px" /></div>
            <div className="addon-info">
              <b className="navy">{s?.name || r.serviceId}</b>
              <div className="xs muted">{r.details} · <Clock size={11} /> {when(r.schedule)}</div>
            </div>
            <div className="addon-side">
              <b>{inr(r.charge)}</b>
              <Badge>{r.status}</Badge>
              {editable && r.status === 'Pending' && <button type="button" className="btn btn-ghost btn-sm addon-cancel" onClick={() => cancel(r)} aria-label="Cancel service"><XCircle size={14} /> Cancel</button>}
            </div>
          </div>
        );
      })}

      <Modal open={picking && !detail} onClose={() => setPicking(false)} title={`Add a service — ${bk.id}`} size="lg"
        footer={<button type="button" className="btn btn-light" onClick={() => setPicking(false)}>Close</button>}>
        <p className="small muted mb-16"><Sparkles size={14} /> Choose a service for your stay ({fmtDate(bk.checkIn)} → {fmtDate(bk.checkOut)}). You pay for it at check-out.</p>
        <div className="addon-grid">
          {store.services.filter((s) => s.available).map((s) => {
            const from = priceFrom(s);
            return (
              <button type="button" key={s.id} className="addon-pick" onClick={() => setDetail(s)}>
                <div className="addon-pick-img"><Img src={s.image} alt={s.name} sizes="(max-width: 640px) 100vw, 260px" /></div>
                <div className="addon-pick-body">
                  <b className="navy">{s.name}</b>
                  <span className="xs muted">{from.prefix}{inr(s.options?.length ? from.amount : servicePrice(s.id, bk.categoryId))} {from.unit}</span>
                </div>
              </button>
            );
          })}
        </div>
      </Modal>

      {detail && (
        <ServiceModal service={detail} categoryId={bk.categoryId} minDate={minDate} maxDate={bk.checkOut} guests={bk.adults + bk.children} nights={nights(bk.checkIn, bk.checkOut)}
          onClose={() => !busy && setDetail(null)} onConfirm={add} />
      )}
    </div>
  );
}
