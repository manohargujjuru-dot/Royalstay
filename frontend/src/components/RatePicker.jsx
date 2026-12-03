import { Check } from 'lucide-react';
import { Qty } from './ui';
import { inr } from '../utils/helpers';
import { ruleOf, ruleLimits, singleChoice } from '../utils/serviceRules';

/**
 * Lets a guest or receptionist choose from a service's rate list.
 * `lines` are the chosen entries for this service: [{ id, option, qty, ... }].
 * How the choice works follows the service's rule (utils/serviceRules):
 *   items — a counter per item (a per-km entry takes the distance);  once — tick each option at most once;
 *   per_day / per_person_night — pick one package / plan (the days or the automatic quantity are set by the caller).
 */
export default function RatePicker({ service, lines, onSet, ctx = {} }) {
  const rule = ruleOf(service);
  const single = singleChoice(service);
  const lim = ruleLimits(service, ctx);
  const total = lines.reduce((sum, l) => sum + (service.options.find((o) => o.label === l.option)?.price || 0) * l.qty, 0);
  const chosen = lines[0]?.option;
  const pick = (label) => {
    // one package / plan: switching clears the previous one and keeps its quantity
    onSet(label, lines[0]?.qty || lim.fixed || 1, true);
  };
  return (
    <div className={`rates rates-${rule}`}>
      {service.options.map((o) => {
        const qty = lines.find((l) => l.option === o.label)?.qty || 0;
        if (single || rule === 'once') {
          const on = single ? chosen === o.label : qty > 0;
          return (
            <button type="button" key={o.label} className={`rate rate-pick ${on ? 'on' : ''}`} aria-pressed={on}
              onClick={() => (single ? pick(o.label) : onSet(o.label, on ? 0 : 1))}>
              <span className={`rate-tick ${single ? 'radio' : ''}`}>{on && <Check size={13} />}</span>
              <span className="rate-name">{o.label}<small>{inr(o.price)}{rule === 'per_person_night' ? ' per person / night' : rule === 'per_day' ? ` per ${lim.unit}` : ''}</small></span>
              <b className="rate-sum">{on ? inr(o.price * (single ? qty || 1 : 1)) : ''}</b>
            </button>
          );
        }
        const max = rule === 'per_person' ? Math.max(0, lim.max - lines.filter((l) => l.option !== o.label).reduce((s, l) => s + l.qty, 0)) : 50;
        return (
          <div key={o.label} className={`rate ${qty ? 'on' : ''}`}>
            <span className="rate-name">{o.label}<small>{inr(o.price)}{o.perKm ? ' per km' : ''}</small></span>
            {o.perKm ? (
              <label className="rate-km">
                <input type="number" className="input input-sm" min="0" max="500" value={qty || ''} placeholder="0" aria-label={`${service.name} distance in km`}
                  onChange={(e) => onSet(o.label, Math.max(0, Math.min(500, Math.round(Number(e.target.value) || 0))))} /> km
              </label>
            ) : <Qty value={qty} min={0} max={max} onChange={(v) => onSet(o.label, v)} />}
            <b className="rate-sum">{qty ? inr(o.price * qty) : '—'}</b>
          </div>
        );
      })}
      {total > 0 && <div className="rate-total"><span>{service.name} total</span><b>{inr(total)}</b></div>}
    </div>
  );
}

/** Adds, updates or removes one rate-list line inside the chosen services. */
export function setRateLine(all, id, option, qty, defaults, only = false) {
  const mine = all.find((l) => l.id === id);
  const chosen = only ? all.filter((l) => !(l.id === id && l.option !== option)) : all; // one package: drop the others
  const rest = chosen.filter((l) => !(l.id === id && l.option === option));
  if (!qty) return rest;
  const line = { date: mine?.date ?? defaults.date, time: mine?.time ?? defaults.time, id, option, qty };
  return chosen.some((l) => l.id === id && l.option === option) ? chosen.map((l) => (l.id === id && l.option === option ? { ...l, qty } : l)) : [...rest, line];
}
