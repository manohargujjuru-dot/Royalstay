import { BedDouble, Check, Plus } from 'lucide-react';
import { inr, servicePrice, getService } from '../utils/helpers';

/** Suggested (never forced) when there are more children than the room is meant for. */
export default function ExtraBed({ cat, children, nights, date, services, onChange }) {
  const bed = getService('extrabed');
  if (!cat || !bed?.available || children <= cat.children || nights < 1) return null;

  const price = servicePrice('extrabed', cat.id);
  const line = services.find((s) => s.id === 'extrabed');
  const added = line && line.qty >= nights; // the extra bed is charged once per night
  const others = services.filter((s) => s.id !== 'extrabed');
  const add = () => onChange([...others, { id: 'extrabed', qty: nights, date, time: '' }]);

  return (
    <div className="notice gold mt-16" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      <BedDouble size={22} />
      <div style={{ flex: '1 1 220px' }}>
        <b>We recommend an extra bed</b>
        <div className="small">
          {cat.name} is meant for {cat.children} {cat.children === 1 ? 'child' : 'children'} and you have {children}.
          {' '}Extra bed: {inr(price)} × {nights} night{nights > 1 ? 's' : ''} = <b>{inr(price * nights)}</b> + taxes.
        </div>
        {!added && <div className="xs muted">You can also continue without it and the child shares a bed.</div>}
      </div>
      {added
        ? <button type="button" className="btn btn-light btn-sm" onClick={() => onChange(others)}><Check size={15} /> Added · Remove</button>
        : <button type="button" className="btn btn-gold btn-sm" onClick={add}><Plus size={15} /> Add extra bed</button>}
    </div>
  );
}
