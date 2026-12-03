import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { inr } from '../utils/helpers';

// The 360° engine is large, so it is only downloaded when a tour is actually shown.
const PanoViewer = lazy(() => import('./PanoViewer'));

const BATH = { standard: '/panos/bathroom.jpg', deluxe: '/panos/bathroom.jpg', premium: '/panos/luxury-bathroom.jpg', suite: '/panos/luxury-bathroom.jpg' };

/** The areas that can be walked through for a room category. The main scene is the one set by the admin. */
export function roomScenes(cat, pano) {
  const main = pano || cat.pano || '/panos/deluxe-room.jpg';
  const scenes = [{ label: cat.id === 'suite' ? 'Living Room' : 'Bedroom', src: main }];
  if (cat.id === 'suite') scenes.push({ label: 'Bedroom', src: '/panos/premium-room.jpg' });
  if (BATH[cat.id]) scenes.push({ label: 'Bathroom', src: BATH[cat.id] }, { label: 'Entrance', src: '/panos/entrance.jpg' });
  return scenes;
}

/** True once the element is within a screen's height of being visible. */
function useNearViewport() {
  const ref = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '300px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

/** `room` (optional) is one room number with its own 360° photo; otherwise the room type's tour is shown. */
export default function RoomTour({ cat, room, height }) {
  const [ref, near] = useNearViewport();
  const info = (
    <>
      <b>{cat.name}{room ? ` · Room ${room.no}` : ''}</b>
      <div className="pv-price">{inr(cat.rate)} <small>/ night</small></div>
      <div>{cat.bed} · {cat.size} sq.ft</div>
      <div>Up to {cat.adults} adults, {cat.children} children</div>
      <div className="pv-amen">{cat.amenities.slice(0, 6).join(' · ')}</div>
    </>
  );
  return (
    <div ref={ref}>
      {near ? (
        <Suspense fallback={<div className="pv-fallback" style={{ minHeight: height || 480 }}>Loading 360° viewer…</div>}>
          <PanoViewer key={`${cat.id}-${room?.no || ''}`} scenes={roomScenes(cat, room?.pano)} title={room ? `${cat.name} · Room ${room.no}` : cat.name} info={info} height={height} />
        </Suspense>
      ) : <div className="pv-fallback" style={{ minHeight: height || 480 }}>360° viewer</div>}
    </div>
  );
}
