import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Check, Info } from 'lucide-react';
import { Modal, Img, Qty, Field } from './ui';
import RatePicker, { setRateLine } from './RatePicker';
import { inr, servicePrice, priceFrom, TODAY } from '../utils/helpers';
import { ruleOf, ruleLimits, singleChoice, autoQtyText, QTY_RULES } from '../utils/serviceRules';

/** Add-ons chosen on the website before the room: kept until the booking screen picks them up. */
const PENDING = 'royalstay-addons';
export const readPendingAddons = () => { try { return JSON.parse(sessionStorage.getItem(PENDING)) || []; } catch { return []; } };
export const clearPendingAddons = () => sessionStorage.removeItem(PENDING);
export const addPendingAddons = (id, lines) => sessionStorage.setItem(PENDING, JSON.stringify([...readPendingAddons().filter((l) => l.id !== id), ...lines]));

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Details pop-up for one add-on service: choose package / items / people / days, date and time, then add it.
 * `guests` and `nights` describe the stay (unknown before a room is chosen); the service's rule decides
 * what the guest can pick — see utils/serviceRules.
 */
export default function ServiceModal({ service, current = [], categoryId, minDate = TODAY, maxDate, guests = null, nights = null, onConfirm, onClose }) {
  const ctx = { guests, nights };
  const rule = ruleOf(service);
  const lim = ruleLimits(service, ctx);
  const hasRates = service.options?.length > 0;
  const single = singleChoice(service);
  const editing = current.length > 0;
  const startQty = lim.fixed || (rule === 'per_person' ? Math.min(guests || 1, lim.max) : 1);
  const [lines, setLines] = useState(() => (editing ? current : hasRates ? [] : [{ id: service.id, qty: startQty }]));
  const [when, setWhen] = useState({ date: current[0]?.date || minDate, time: current[0]?.time || '10:00' });
  const [error, setError] = useState('');
  const price = (l) => servicePrice(service.id, categoryId, l.option) * l.qty;
  const total = lines.reduce((sum, l) => sum + price(l), 0);
  const from = priceFrom(service);
  const auto = autoQtyText(service, ctx);
  const setQty = (qty) => setLines((all) => all.map((l) => ({ ...l, qty })));

  const confirm = () => {
    if (!lines.length) return setError(service.id === 'cab' ? 'Choose a distance first.' : single ? 'Choose a package.' : rule === 'once' ? 'Choose at least one option.' : 'Choose at least one item.');
    if (!when.date || when.date < minDate || (maxDate && when.date > maxDate)) return setError('Pick a date within your stay.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(when.time || '')) return setError('Pick a time for this service.');
    return onConfirm(lines.map((l) => ({ ...l, ...when, qty: lim.fixed || l.qty })));
  };

  // the counter (people / days) for services that have one, next to the package choice
  const counter = (rule === 'per_person' || rule === 'per_day') && (!hasRates || single) && (
    <div className="row between mt-16 svc-qty">
      <b className="small">{rule === 'per_person' ? 'Number of people' : `Number of ${lim.unit}s`}<span className="xs muted" style={{ display: 'block', fontWeight: 400 }}>
        {rule === 'per_person' ? (guests ? `Up to ${plural(guests, 'guest')} on this booking` : 'Up to the guests on your booking') : nights ? `Up to ${plural(lim.max, lim.unit)} of your stay` : 'Within your stay'}</span></b>
      <Qty value={lines[0]?.qty || 1} min={1} max={lim.max} onChange={(q) => { setError(''); if (lines.length) setQty(q); }} />
    </div>
  );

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
      <div className="svc-rule xs"><Info size={13} /> {QTY_RULES[rule].help.replace(/ \(e\.g\..*\)/, '')}</div>

      {hasRates ? (
        <>
          <div className="small bold mt-16">{service.id === 'cab' ? 'Choose the distance you will travel' : single ? 'Choose one package' : rule === 'once' ? 'Choose what you need' : 'Choose your items'}</div>
          <RatePicker service={service} lines={lines} ctx={ctx}
            onSet={(option, qty, only) => { setError(''); setLines((all) => setRateLine(all, service.id, option, single ? (lines[0]?.qty || startQty) : qty, when, only)); }} />
        </>
      ) : rule === 'items' ? (
        <div className="row between mt-16 svc-qty">
          <b className="small">Quantity</b>
          <Qty value={lines[0]?.qty || 1} min={1} max={50} onChange={(qty) => setLines([{ id: service.id, qty }])} />
        </div>
      ) : null}
      {counter}
      {lim.rule === 'once' && !hasRates && <div className="small muted mt-16">Booked once for your stay.</div>}
      {auto && <div className="notice small mt-16">Charged for <b>{auto}</b>{lim.fixed ? <> = {plural(lim.fixed, rule === 'per_night' ? 'night' : 'plate')}</> : null}. It updates automatically if you change your guests or dates.</div>}

      <div className="form-grid mt-16">
        <Field label={rule === 'per_person_night' || rule === 'per_night' ? 'Starting from' : 'Date'}><input type="date" className="input" min={minDate} max={maxDate} value={when.date} onChange={(e) => { setError(''); setWhen({ ...when, date: e.target.value }); }} /></Field>
        <Field label="Time"><input type="time" className="input" required value={when.time} onChange={(e) => { setError(''); setWhen({ ...when, time: e.target.value }); }} /></Field>
      </div>
      <div className="summary-line summary-total"><span>Amount</span><span>{inr(lim.fixed ? lines.reduce((s, l) => s + servicePrice(service.id, categoryId, l.option) * lim.fixed, 0) : total)}</span></div>
      {error && <div className="err">{error}</div>}
    </Modal>,
    document.body,
  );
}
