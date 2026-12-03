/**
 * How much of an add-on one booking can order, as on hotel booking sites. The server checks the same rules.
 *   items            any number of each item or distance        (laundry pieces, cab km)
 *   per_person       one per guest, up to the guests booked      (spa)
 *   once             each option at most once per booking        (airport pickup / drop)
 *   per_day          one package, for up to the stay's days      (tourist guide, candlelight dinner)
 *   per_person_night one plan for every guest, every night       (meal plans) — quantity is automatic
 *   per_night        one per night of the stay                   (extra bed) — quantity is automatic
 */
export const QTY_RULES = {
  items: { label: 'Items / distance', help: 'Guests choose how many of each item (laundry pieces, cab km).' },
  per_person: { label: 'Per person', help: 'Up to the number of guests on the booking (e.g. spa).' },
  once: { label: 'Once per booking', help: 'Each option can be booked once (e.g. airport pickup, airport drop).' },
  per_day: { label: 'Per day (one package)', help: 'One package, for up to the number of days of the stay (e.g. tourist guide).' },
  per_person_night: { label: 'Per person per night (plan)', help: 'One plan for every guest, every night — calculated automatically (e.g. meal plans).' },
  per_night: { label: 'Per night', help: 'One per night of the stay — calculated automatically (e.g. extra bed).' },
};

export const ruleOf = (svc) => (svc && QTY_RULES[svc.qtyRule] ? svc.qtyRule : 'items');

/** Stay context: guests and nights; either may be unknown (null) before a room is chosen. */
export function ruleLimits(svc, { guests, nights } = {}) {
  const rule = ruleOf(svc);
  const days = nights ? Math.max(1, nights) : null;
  switch (rule) {
    case 'per_person': return { rule, min: 1, max: guests || 7, unit: 'person', fixed: null };
    case 'once': return { rule, min: 1, max: 1, unit: '', fixed: 1 };
    case 'per_day': return { rule, min: 1, max: days || 14, unit: svc.id === 'candle' ? 'evening' : 'day', fixed: null };
    case 'per_person_night': return { rule, min: 1, max: null, unit: '', fixed: guests && days ? guests * days : null };
    case 'per_night': return { rule, min: 1, max: null, unit: 'night', fixed: days };
    default: return { rule, min: 1, max: 50, unit: '', fixed: null };
  }
}

/** Single choice from the rate list (one package / one plan), instead of a counter per option. */
export const singleChoice = (svc) => ['per_day', 'per_person_night'].includes(ruleOf(svc)) && svc.options?.length > 0;

/** Keeps chosen add-ons within the rules when guests or dates change (e.g. a meal plan follows the nights). */
export function normalizeServiceLines(lines, catalog, ctx) {
  const out = [];
  const seen = new Set();
  for (const l of lines) {
    const svc = catalog.find((s) => s.id === l.id);
    if (!svc) { out.push(l); continue; }
    const lim = ruleLimits(svc, ctx);
    if (singleChoice(svc) || (lim.rule === 'per_night' || (lim.rule === 'per_person_night'))) {
      if (seen.has(svc.id)) continue; // one package / plan per booking
      seen.add(svc.id);
    }
    let qty = l.qty;
    if (lim.fixed) qty = lim.fixed;
    else if (lim.max) qty = Math.min(qty, lim.max);
    if (lim.rule === 'once') {
      const key = `${svc.id}|${l.option || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      qty = 1;
    }
    out.push(qty === l.qty ? l : { ...l, qty });
  }
  if (lines.length !== out.length) return out;
  return out.every((l, i) => l === lines[i]) ? lines : out;
}

/** "× 3 guests × 2 nights" style explanation of an automatic quantity. */
export function autoQtyText(svc, { guests, nights } = {}) {
  const rule = ruleOf(svc);
  if (rule === 'per_person_night') return guests && nights ? `${guests} guest${guests > 1 ? 's' : ''} × ${nights} night${nights > 1 ? 's' : ''}` : 'every guest, every night of your stay';
  if (rule === 'per_night') return nights ? `${nights} night${nights > 1 ? 's' : ''}` : 'every night of your stay';
  return '';
}
