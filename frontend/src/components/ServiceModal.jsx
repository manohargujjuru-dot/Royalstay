import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Check } from 'lucide-react';
import { Modal, Img, Qty, Field } from './ui';
import RatePicker, { setRateLine } from './RatePicker';
import { inr, servicePrice, priceFrom, TODAY } from '../utils/helpers';

/** Add-ons chosen on the website before the room: kept until the booking screen picks them up. */
const PENDING = 'royalstay-addons';
export const readPendingAddons = () => { try { return JSON.parse(sessionStorage.getItem(PENDING)) || []; } catch { return []; } };
export const clearPendingAddons = () => sessionStorage.removeItem(PENDING);
export const addPendingAddons = (id, lines) => sessionStorage.setItem(PENDING, JSON.stringify([...readPendingAddons().filter((l) => l.id !== id), ...lines]));

/** Details pop-up for one add-on service: choose distance / items / quantity, date and time, then add it. */
export default function ServiceModal({ service, current = [], categoryId, minDate = TODAY, maxDate, onConfirm, onClose }) {
  const hasRates = service.options?.length > 0;
  const editing = current.length > 0;
  const [lines, setLines] = useState(() => (editing ? current : hasRates ? [] : [{ id: service.id, qty: 1 }]));
  const [when, setWhen] = useState({ date: current[0]?.date || minDate, time: current[0]?.time || '10:00' });
  const [error, setError] = useState('');
  const price = (l) => servicePrice(service.id, categoryId, l.option) * l.qty;
  const total = lines.reduce((sum, l) => sum + price(l), 0);
  const from = priceFrom(service);

  const confirm = () => {
    if (!lines.length) return setError(service.id === 'cab' ? 'Choose a distance first.' : 'Choose at least one item.');
    if (!when.date || when.date < minDate || (maxDate && when.date > maxDate)) return setError('Pick a date within your stay.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(when.time || '')) return setError('Pick a time for this service.');
    return onConfirm(lines.map((l) => ({ ...l, ...when })));
  };

  return createPortal(
    <Modal open onClose={onClose} title={service.name} size="svc"
      footer={<><button type="button" className="btn btn-light" onClick={onClose}>Cancel</button><button type="button" className="btn btn-gold" onClick={confirm}>{editing ? <><Check size={16} /> Update</> : <><Plus size={16} /> Add to Booking</>}</button></>}>
      <div className="svc-head">
        <div className="svc-img"><Img src={service.image} alt={service.name} sizes="140px" /></div>
        <div>
          <p className="muted small">{service.desc}</p>
          <div className="price" style={{ fontSize: 19 }}><small>{from.prefix}</small>{inr(hasRates ? from.amount : servicePrice(service.id, categoryId))} <small>{from.unit}</small></div>
        </div>
      </div>

      {hasRates ? (
        <>
          <div className="small bold mt-16">{service.id === 'cab' ? 'Choose the distance you will travel' : 'Choose your items'}</div>
          <RatePicker service={service} lines={lines} onSet={(option, qty) => { setError(''); setLines((all) => setRateLine(all, service.id, option, qty, when)); }} />
        </>
      ) : (
        <div className="row between mt-16 svc-qty">
          <b className="small">Quantity</b>
          <Qty value={lines[0]?.qty || 1} min={1} max={50} onChange={(qty) => setLines([{ id: service.id, qty }])} />
        </div>
      )}

      <div className="form-grid mt-16">
        <Field label="Date"><input type="date" className="input" min={minDate} max={maxDate} value={when.date} onChange={(e) => { setError(''); setWhen({ ...when, date: e.target.value }); }} /></Field>
        <Field label="Time"><input type="time" className="input" required value={when.time} onChange={(e) => { setError(''); setWhen({ ...when, time: e.target.value }); }} /></Field>
      </div>
      <div className="summary-line summary-total"><span>Amount</span><span>{inr(total)}</span></div>
      {error && <div className="err">{error}</div>}
    </Modal>,
    document.body,
  );
}
