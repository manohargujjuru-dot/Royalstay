import { useEffect, useRef, useState } from 'react';
import { Viewer } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import { Rotate3d, ZoomIn, ZoomOut, Maximize2, Minimize2, Pause, Play, Info, X, Loader2 } from 'lucide-react';

const ANGLES = [
  ['Front', 0, 0],
  ['Right', Math.PI / 2, 0],
  ['Back', Math.PI, 0],
  ['Left', -Math.PI / 2, 0],
  ['Ceiling', 0, 1.35],
  ['Floor', 0, -1.35],
];
const thumb = (src) => (src.startsWith('/panos/') ? src.replace('/panos/', '/panos/thumbs/') : src);

/**
 * True 360° viewer (equirectangular sphere): drag / swipe to look around, pinch or wheel to zoom,
 * one-tap viewing angles, auto-rotate, full screen, and a scene strip to walk between areas.
 */
export default function PanoViewer({ scenes, title, info, height = 480 }) {
  const wrap = useRef(null);
  const box = useRef(null);
  const viewer = useRef(null);
  const [scene, setScene] = useState(0);
  const [auto, setAuto] = useState(true);
  const [full, setFull] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [state, setState] = useState('loading'); // loading | ready | error
  const src = scenes[Math.min(scene, scenes.length - 1)]?.src;

  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Created on the next tick: React's development double-mount would otherwise destroy a viewer
    // mid-download, and the library then never finishes loading that image for its replacement.
    const timer = setTimeout(() => {
      viewer.current = new Viewer({ container: box.current, navbar: false, defaultZoomLvl: 0, mousewheelCtrlKey: true, touchmoveTwoFingers: false, loadingTxt: '' });
      setReady(true);
    }, 0);
    return () => { clearTimeout(timer); viewer.current?.destroy(); viewer.current = null; setReady(false); };
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    let stale = false;
    setState('loading');
    viewer.current.setPanorama(src, { showLoader: false, transition: false })
      .then(() => !stale && setState('ready'))
      .catch(() => !stale && setState('error'));
    return () => { stale = true; };
  }, [ready, src]);

  useEffect(() => {
    if (!auto || state !== 'ready') return undefined;
    let frame;
    let last = performance.now();
    const spin = (t) => {
      const v = viewer.current;
      if (v) { const p = v.getPosition(); v.rotate({ yaw: p.yaw + (t - last) * 0.00008, pitch: p.pitch }); }
      last = t;
      frame = requestAnimationFrame(spin);
    };
    frame = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(frame);
  }, [auto, state]);

  useEffect(() => {
    const onFs = () => { setFull(document.fullscreenElement === wrap.current); viewer.current?.autoSize(); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const look = (yaw, pitch) => { setAuto(false); viewer.current?.animate({ yaw, pitch, speed: '6rpm' }); };
  const zoom = (step) => viewer.current?.zoom(viewer.current.getZoomLevel() + step);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : wrap.current.requestFullscreen?.());

  return (
    <div className={`pv ${full ? 'pv-full' : ''}`} ref={wrap} aria-label={`360 degree view of ${title}`}>
      <div className="pv-stage" style={full ? undefined : { '--pv-h': `${height}px` }}>
        <div className="pv-canvas" ref={box} onPointerDown={() => setAuto(false)} />
        <span className="pv-badge"><Rotate3d size={15} /> 360° · {scenes[scene]?.label || title}</span>
        {state === 'loading' && <div className="pv-state"><Loader2 size={30} className="spin" /> Loading 360° view…</div>}
        {state === 'error' && <div className="pv-state">This 360° image could not be loaded.</div>}
        <div className="pv-tools">
          <button type="button" onClick={() => zoom(15)} title="Zoom in" aria-label="Zoom in"><ZoomIn size={17} /></button>
          <button type="button" onClick={() => zoom(-15)} title="Zoom out" aria-label="Zoom out"><ZoomOut size={17} /></button>
          <button type="button" onClick={() => setAuto(!auto)} title={auto ? 'Stop auto-rotate' : 'Auto-rotate'} aria-label="Auto-rotate" aria-pressed={auto}>{auto ? <Pause size={17} /> : <Play size={17} />}</button>
          {info && <button type="button" onClick={() => setShowInfo(!showInfo)} title="Room information" aria-label="Room information" aria-pressed={showInfo}><Info size={17} /></button>}
          <button type="button" onClick={toggleFull} title={full ? 'Exit full screen' : 'Full screen'} aria-label="Full screen">{full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</button>
        </div>
        {showInfo && info && (
          <div className="pv-info">
            <button type="button" className="pv-info-x" onClick={() => setShowInfo(false)} aria-label="Close information"><X size={15} /></button>
            {info}
          </div>
        )}
      </div>
      <div className="pv-bar">
        <div className="pv-angles">
          <span>Viewing angle</span>
          {ANGLES.map(([label, yaw, pitch]) => <button key={label} type="button" onClick={() => look(yaw, pitch)}>{label}</button>)}
        </div>
        {scenes.length > 1 && (
          <div className="pv-scenes">
            {scenes.map((s, i) => (
              <button key={s.label} type="button" className={i === scene ? 'on' : ''} onClick={() => setScene(i)}>
                <img src={thumb(s.src)} alt="" loading="lazy" />
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
