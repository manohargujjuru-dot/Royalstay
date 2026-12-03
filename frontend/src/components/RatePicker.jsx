import { Qty } from './ui';
import { inr } from '../utils/helpers';

/**
 * Lets a guest or receptionist choose from a service's rate list.
 * `lines` are the chosen entries for this service: [{ id, option, qty, ... }].
 * For a per-km entry the quantity is the number of kilometres.
 */
export default function RatePicker({ service, lines, onSet }) {
  const total = lines.reduce((sum, l) => sum + (service.options.find((o) => o.label === l.option)?.price || 0) * l.qty, 0);
  return (
    <div className="rates">
      {service.options.map((o) => {
        const qty = lines.find((l) => l.option === o.label)?.qty || 0;
        return (
          <div key={o.label} className={`rate ${qty ? 'on' : ''}`}>
            <span className="rate-name">{o.label}<small>{inr(o.price)}{o.perKm ? ' per km' : ''}</small></span>
            {o.perKm ? (
              <label className="rate-km">
                <input type="number" className="input input-sm" min="0" max="500" value={qty || ''} placeholder="0" aria-label={`${service.name} distance in km`}
                  onChange={(e) => onSet(o.label, Math.max(0, Math.min(500, Math.round(Number(e.target.value) || 0))))} /> km
              </label>
            ) : <Qty value={qty} min={0} max={50} onChange={(v) => onSet(o.label, v)} />}
            <b className="rate-sum">{qty ? inr(o.price * qty) : '—'}</b>
          </div>
        );
      })}
      {total > 0 && <div className="rate-total"><span>{service.name} total</span><b>{inr(total)}</b></div>}
    </div>
  );
}

/** Adds, updates or removes one rate-list line inside the chosen services. */
export function setRateLine(chosen, id, option, qty, defaults) {
  const mine = chosen.find((l) => l.id === id);
  const rest = chosen.filter((l) => !(l.id === id && l.option === option));
  if (!qty) return rest;
  const line = { date: mine?.date ?? defaults.date, time: mine?.time ?? defaults.time, id, option, qty };
  return chosen.some((l) => l.id === id && l.option === option) ? chosen.map((l) => (l.id === id && l.option === option ? { ...l, qty } : l)) : [...rest, line];
}
