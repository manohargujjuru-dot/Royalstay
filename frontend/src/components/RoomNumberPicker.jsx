import { useEffect, useState } from 'react';
import { BedDouble, Rotate3d, Check, Shuffle, Lock, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/HotelStore';
import { API_MODE, api } from '../api/client';
import { getCategory } from '../utils/helpers';

/** Small preview of a 360° photo (the demo panoramas have ready-made thumbnails). */
const panoThumb = (src = '') => (src.startsWith('/panos/') ? src.replace('/panos/', '/panos/thumbs/') : src);

/**
 * Online booking: every room of the chosen type is shown as a block with its room number and 360° view.
 * The guest can look around any room, and choose one that is free for their dates
 * (or leave it to the hotel with "Any available room").
 */
export default function RoomNumberPicker({ categoryId, checkIn, checkOut, value, onChange, onTour }) {
  const store = useStore();
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState('');
  const cat = getCategory(categoryId);

  useEffect(() => {
    let stale = false;
    setRooms(null);
    setError('');
    const load = API_MODE
      ? api.get(`/availability/rooms?categoryId=${encodeURIComponent(categoryId)}&checkIn=${checkIn}&checkOut=${checkOut}`)
      : Promise.resolve((() => {
        const free = new Set(store.assignableRooms(categoryId, checkIn, checkOut).map((r) => r.no));
        return store.rooms.filter((r) => r.categoryId === categoryId)
          .map((r) => ({ no: r.no, floor: r.floor, pano: r.pano || cat?.pano || '', ownPano: !!r.pano, available: free.has(r.no) }));
      })());
    load.then((list) => {
      if (stale) return;
      const sorted = [...list].sort((a, b) => a.no.localeCompare(b.no, undefined, { numeric: true }));
      setRooms(sorted);
      if (value && !sorted.some((r) => r.no === value && r.available)) onChange(''); // the chosen room was just taken
    }).catch((e) => !stale && (setRooms([]), setError(e.message)));
    return () => { stale = true; };
  }, [categoryId, checkIn, checkOut]); // eslint-disable-line react-hooks/exhaustive-deps

  const freeCount = rooms?.filter((r) => r.available).length || 0;

  return (
    <div className="room-pick" onClick={(e) => e.stopPropagation()}>
      <div className="room-pick-head">
        <div>
          <b className="navy">Choose your {cat?.name} — room number</b>
          <div className="xs muted">{rooms ? `${freeCount} of ${rooms.length} rooms free for your dates · ` : ''}tap the photo for a 360° look around</div>
        </div>
        {value && <span className="badge b-gold">Room {value} chosen</span>}
      </div>
      {rooms === null && <div className="small muted">Loading rooms…</div>}
      {error && <div className="notice red small">{error}</div>}
      {rooms && (
        <div className="room-pick-grid">
          <button type="button" className={`room-tile any ${!value ? 'on' : ''}`} onClick={() => onChange('')} aria-pressed={!value}>
            <div className="room-tile-img any-img"><Shuffle size={26} /></div>
            <div className="room-tile-body">
              <b>Any free room</b>
              <span className="xs muted">Assigned at check-in</span>
            </div>
            {!value && <span className="room-tile-check"><Check size={14} /></span>}
          </button>
          {rooms.map((r) => (
            <div key={r.no} className={`room-tile ${value === r.no ? 'on' : ''} ${r.available ? '' : 'taken'}`}>
              <button type="button" className="room-tile-img" onClick={() => onTour(r)} aria-label={`360° view of room ${r.no}`}>
                {r.pano ? <img src={panoThumb(r.pano)} alt="" loading="lazy" /> : <BedDouble size={26} />}
                <span className="room-tile-no">{r.no}</span>
                <span className="room-tile-360"><Rotate3d size={13} /> 360°</span>
              </button>
              <button type="button" className="room-tile-body" disabled={!r.available} onClick={() => onChange(r.no)} aria-pressed={value === r.no}>
                <b>Room {r.no}</b>
                <span className="xs muted">Floor {r.floor}</span>
                {r.available
                  ? <span className={`btn btn-sm ${value === r.no ? 'btn-primary' : 'btn-light'}`}>{value === r.no ? <><Check size={12} /> Chosen</> : 'Reserve'}</span>
                  : <span className="room-tile-off"><Lock size={11} /> Booked</span>}
              </button>
              {value === r.no && <span className="room-tile-check"><Check size={14} /></span>}
            </div>
          ))}
        </div>
      )}
      {value && (
        <div className="room-hold"><ShieldCheck size={16} className="gold" />
          <span><b>Room {value}</b> will be reserved in your name when you continue to payment. Once the booking is confirmed nobody else can book it for your dates.</span>
        </div>
      )}
      {rooms && !freeCount && !error && <div className="small muted mt-8">No specific room can be reserved for these dates — the hotel will assign one at check-in.</div>}
    </div>
  );
}
