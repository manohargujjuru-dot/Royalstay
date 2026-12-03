import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useHotel } from '../utils/hotel';
import '../styles/splash.css';

/**
 * Opening animation for the website: the Royal Stay logo appears in a white medallion while a gold ring
 * draws around it, then the hotel name rises letter by letter with the tagline underneath.
 * Shown once per browser session (not on every page change); a click or key press skips it.
 */
const SEEN = 'rs-splash-seen';
const LENGTH = 2900; // ms until the splash starts to leave
const EXIT = 650; // ms for the fade-out

export default function Splash() {
  const { name, tagline, logo } = useHotel();
  const [phase, setPhase] = useState(() => {
    try { return sessionStorage.getItem(SEEN) ? 'done' : 'show'; } catch { return 'show'; }
  });

  useEffect(() => {
    if (phase !== 'show') return undefined;
    try { sessionStorage.setItem(SEEN, '1'); } catch { /* private mode: show it anyway */ }
    const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.add('splash-lock');
    const leave = () => setPhase('leave');
    const t = setTimeout(leave, quick ? 900 : LENGTH);
    window.addEventListener('keydown', leave);
    return () => { clearTimeout(t); window.removeEventListener('keydown', leave); };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'leave') return undefined;
    const t = setTimeout(() => setPhase('done'), EXIT);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'done') document.documentElement.classList.remove('splash-lock');
  }, [phase]);

  if (phase === 'done') return null;
  const mark = logo && logo !== '/logo.png' ? logo : '/logo-mark.png';
  const title = name || 'Royal Stay';

  return createPortal(
    <div className={`splash ${phase === 'leave' ? 'leave' : ''}`} role="presentation" onClick={() => setPhase('leave')} aria-hidden="true">
      <div className="splash-glow" />
      <div className="splash-center">
        <div className="splash-medal">
          <svg className="splash-ring" viewBox="0 0 200 200">
            <defs>
              <linearGradient id="splashGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#fff3c4" />
                <stop offset=".45" stopColor="#D4AF37" />
                <stop offset="1" stopColor="#a8821c" />
              </linearGradient>
            </defs>
            <circle cx="100" cy="100" r="94" />
          </svg>
          <div className="splash-disc"><img src={mark} alt="" /></div>
          <span className="splash-spark" />
        </div>
        <h1 className="splash-name">
          {[...title].map((ch, i) => (
            <span key={i} style={{ animationDelay: `${1.05 + i * 0.06}s` }}>{ch === ' ' ? ' ' : ch}</span>
          ))}
        </h1>
        <div className="splash-tag"><i /><span>{tagline || 'Luxury Hotel & Suites'}</span><i /></div>
      </div>
    </div>,
    document.body
  );
}
