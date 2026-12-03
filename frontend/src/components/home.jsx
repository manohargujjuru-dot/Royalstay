// Moving parts of the home page: scroll-in slides, counting numbers, offer slider, promo film and pop-in ad.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Maximize, Minimize, Pause, Play, Tag, Volume2, VolumeX, X } from 'lucide-react';
import { Icon } from './ui';
import { inr } from '../utils/helpers';
import '../styles/home.css';
import { HOTEL } from '../data/mock';
import { useStore } from '../context/storeContext';

const useHotelName = () => useStore()?.hotel?.name || HOTEL.name;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True once (or while, with `once: false`) the element is on screen. */
function useOnScreen({ once = true, threshold = 0.15 } = {}) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !ref.current) return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (once) { if (e.isIntersecting) { setSeen(true); io.disconnect(); } } else setSeen(e.isIntersecting);
    }, { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [once, threshold]);
  return [ref, seen];
}

/** Slides its content in from the left, right or bottom when scrolled to. */
export function Reveal({ from = 'up', delay = 0, className = '', children }) {
  const [ref, seen] = useOnScreen();
  return <div ref={ref} className={`reveal from-${from} ${seen ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

/** Counts up to the number at the start of values such as "18", "12K+" or "4.8★". */
export function CountUp({ value }) {
  const [ref, seen] = useOnScreen();
  const [, num, rest] = String(value).match(/^([\d.]+)(.*)$/) || [];
  const still = !num || rest.startsWith('×') || calm();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!seen || still) return undefined;
    let frame; const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / 1600);
      setShown(Number(num) * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [seen, still, num]);
  return <span ref={ref}>{still ? value : `${shown.toFixed(num.includes('.') ? 1 : 0)}${rest}`}</span>;
}

/** Endlessly sliding strip of the hotel's facilities. */
export function Marquee({ items }) {
  return (
    <div className="marquee">
      <div className="marquee-track">
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy === 1}>
            {items.map((f) => <li key={f.title}><Icon name={f.icon} size={18} /> {f.title}</li>)}
          </ul>
        ))}
      </div>
    </div>
  );
}

const worth = (o) => (o.type === 'percent' ? `${o.value}%` : inr(o.value));

/** Sliding coupon tickets, with every running offer listed underneath. Only switched-on coupons are passed in. */
export function OfferSlider({ offers, categories }) {
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const [copied, setCopied] = useState('');
  const n = offers.length;
  const active = n ? at % n : 0;
  // moves on by itself every few seconds; pauses while the pointer is on it or the tab is hidden.
  // With "reduce motion" switched on (e.g. Windows animation effects off) it still moves, but fades instead of sliding.
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => {
    if (n < 2 || hold || hidden) return undefined;
    const t = setTimeout(() => setAt((x) => (x % n) + 1), calm() ? 4000 : 3000);
    return () => clearTimeout(t);
  }, [at, n, hold, hidden]);
  if (!n) return null;
  const roomName = (o) => categories.find((c) => c.id === o.category)?.name;
  const copy = async (code) => {
    // the clipboard is only available on https or localhost, so say so rather than pretend
    try { await navigator.clipboard.writeText(code); setCopied(code); } catch { setCopied(''); window.prompt('Copy your coupon code', code); }
  };
  return (
    <div onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)}>
      <div className="offer-slider">
        <div key={calm() ? active : 'track'} className={`offer-track ${calm() ? 'offer-fade' : ''}`} style={{ transform: `translateX(-${active * 100}%)` }}>
          {offers.map((o, i) => (
            <div key={o.code} className="offer-slide" inert={i !== active}>
              <div className={`offer-worth ${worth(o).length > 5 ? 'long' : ''}`}><b>{worth(o)}</b><span>OFF</span></div>
              <div className="offer-text">
                <span className="eyebrow">Royal Offer</span>
                <h3>{o.label}</h3>
                <p>Valid on {roomName(o) ? `the ${roomName(o)} only` : 'all rooms'} · {worth(o)} off room charges</p>
                <button type="button" className="offer-code" onClick={() => copy(o.code)} aria-label={`Copy coupon ${o.code}`}>
                  <span>{o.code}</span>{copied === o.code ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
                </button>
              </div>
              <Link to={o.category ? `/book?room=${o.category}` : '/book'} className="btn btn-gold">Book Now <ArrowRight size={16} /></Link>
            </div>
          ))}
        </div>
        {n > 1 && (
          <>
            <button className="offer-arrow prev" aria-label="Previous offer" onClick={() => setAt(active + n - 1)}><ChevronLeft size={18} /></button>
            <button className="offer-arrow next" aria-label="Next offer" onClick={() => setAt(active + 1)}><ChevronRight size={18} /></button>
          </>
        )}
      </div>
    </div>
  );
}

/** The promo film: plays silently while on screen, with a pause button. */
// Advertisement sound: an original music bed (public/videos/royal-stay-ad-music.wav) plus a short
// voice-over read by the browser's own voice. Browsers only allow sound after a tap, so it starts muted.
const AD_SCRIPT = (name) => [
  `Welcome to ${name}, in the heart of Hyderabad.`,
  'Palatial suites, regal service, and golden evenings by the pool.',
  `Live like royalty. Book your stay at ${name} today.`,
];
const MUSIC_VOLUME = 0.45;
const MUSIC_UNDER_VOICE = 0.18; // music dips while the voice speaks

/** Picks a pleasant English voice, preferring an Indian-English one. */
function pickVoice() {
  const voices = window.speechSynthesis?.getVoices() || [];
  const en = voices.filter((v) => /^en/i.test(v.lang));
  return en.find((v) => /en-IN/i.test(v.lang) && /female|heera|veena|neerja/i.test(v.name))
    || en.find((v) => /en-IN/i.test(v.lang))
    || en.find((v) => /natural|online/i.test(v.name))
    || en[0] || null;
}

export function PromoVideo() {
  const hotelName = useHotelName();
  const [ref, seen] = useOnScreen({ once: false, threshold: 0.35 });
  const video = useRef(null);
  const music = useRef(null);
  const [paused, setPaused] = useState(calm);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  // full screen: the whole frame (so the sound and play buttons stay), or the bare video on iPhones
  const box = useRef(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current || document.webkitFullscreenElement === box.current);
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('webkitfullscreenchange', on);
    return () => { document.removeEventListener('fullscreenchange', on); document.removeEventListener('webkitfullscreenchange', on); };
  }, []);
  const toggleFull = () => {
    const el = box.current, v = video.current;
    if (document.fullscreenElement || document.webkitFullscreenElement) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone Safari
    setPaused(false);
    v.play().catch(() => {});
  };

  useEffect(() => {
    if (seen && !paused) video.current.play().catch(() => {});
    else video.current.pause();
  }, [seen, paused]);

  // keep the music in step with the film; it never plays while the film is paused or scrolled away
  const soundOn = useRef(false);
  soundOn.current = sound;
  const syncMusic = () => {
    const m = music.current, v = video.current;
    if (!m || !v) return;
    if (!soundOn.current || v.paused) { if (!m.paused) m.pause(); return; }
    const target = (v.currentTime || 0) % (m.duration || 18);
    if (m.paused) {
      try { m.currentTime = target; } catch { /* not loaded yet */ }
      // only a real refusal (sound not allowed) switches sound off; an interrupted start is retried on the next tick
      m.play().catch((e) => { if (e?.name === 'NotAllowedError') setSound(false); });
    } else if (Math.abs(m.currentTime - target) > 0.6 && m.duration) {
      m.currentTime = target; // drifted (e.g. after the film looped): line it up again
    }
  };
  useEffect(() => {
    syncMusic();
    if (!sound && canSpeak) window.speechSynthesis.cancel();
  }, [sound, playing, canSpeak]); // eslint-disable-line react-hooks/exhaustive-deps

  // the music dips while the voice-over speaks
  useEffect(() => {
    if (music.current) music.current.volume = speaking ? MUSIC_UNDER_VOICE : MUSIC_VOLUME;
  }, [speaking]);

  // pausing the film (or scrolling it away) pauses the voice too; playing again resumes it
  useEffect(() => {
    if (!canSpeak || !sound) return;
    if (playing) window.speechSynthesis.resume();
    else window.speechSynthesis.pause();
  }, [playing, sound, canSpeak]);

  // stop every sound when leaving the page
  useEffect(() => () => { if (canSpeak) window.speechSynthesis.cancel(); }, [canSpeak]);

  const narrate = () => {
    if (!canSpeak) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const voice = pickVoice();
    const lines = AD_SCRIPT(hotelName);
    lines.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.lang = voice?.lang || 'en-IN';
      u.rate = 0.95;
      u.pitch = 1;
      u.volume = 1;
      if (i === 0) u.onstart = () => setSpeaking(true);
      if (i === lines.length - 1) { u.onend = () => setSpeaking(false); u.onerror = () => setSpeaking(false); }
      synth.speak(u);
    });
  };

  const toggleSound = () => {
    if (sound) { setSound(false); setSpeaking(false); return; }
    setSound(true);
    setPaused(false);
    // start the advert from the top so the voice-over matches the pictures
    try { video.current.currentTime = 0; } catch { /* ignore */ }
    if (music.current) { try { music.current.currentTime = 0; } catch { /* ignore */ } }
    video.current.play().catch(() => {});
    // voices load a moment after the page on some browsers
    if (canSpeak && !window.speechSynthesis.getVoices().length) window.speechSynthesis.onvoiceschanged = () => { window.speechSynthesis.onvoiceschanged = null; narrate(); };
    else narrate();
  };

  return (
    <div ref={(el) => { ref.current = el; box.current = el; }} className={`promo-video ${full ? 'is-full' : ''}`}>
      {/* smooth 30 fps H.264 first (hardware-decoded almost everywhere); the original WebM as a fallback */}
      <video ref={video} poster="/videos/royal-stay-ad.jpg" muted loop playsInline preload="auto" disablePictureInPicture
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={syncMusic} aria-label="Royal Stay promotional video">
        <source src="/videos/royal-stay-ad.mp4" type="video/mp4" />
        <source src="/videos/royal-stay-ad.webm" type="video/webm" />
      </video>
      <audio ref={music} src="/videos/royal-stay-ad-music.wav" loop preload="none" />
      <button className={`promo-sound ${sound ? 'on' : ''}`} onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'}>
        {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
        <span>{sound ? (speaking ? 'Playing advert' : 'Sound on') : 'Tap for sound'}</span>
        {sound && <i className="eq" aria-hidden="true"><b /><b /><b /></i>}
      </button>
      <div className="promo-controls">
        <button className="promo-toggle" onClick={() => setPaused(playing)} aria-label={playing ? 'Pause video' : 'Play video'} title={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button className="promo-toggle" onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen' : 'Full screen'}>
          {full ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>
    </div>
  );
}

const CLOSED = 'royalstay-ad-closed';

/** Small advertisement that slides in from the corner; stays closed for the visit once dismissed. */
export function PopAd({ offer, image }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!offer || sessionStorage.getItem(CLOSED)) return undefined;
    const t = setTimeout(() => setShow(true), 5000);
    return () => clearTimeout(t);
  }, [offer]);
  if (!show) return null;
  const close = () => { sessionStorage.setItem(CLOSED, '1'); setShow(false); };
  return (
    <aside className="pop-ad" aria-label="Offer">
      <button className="pop-close" onClick={close} aria-label="Close offer"><X size={16} /></button>
      <div className="pop-img" style={{ backgroundImage: `url("${image}")` }} />
      <div className="pop-body">
        <span className="eyebrow">Limited Offer</span>
        <b>{offer.label}</b>
        <p>Code <strong>{offer.code}</strong></p>
        <Link to="/book" className="btn btn-gold btn-sm" onClick={close}>Book Now <ArrowRight size={14} /></Link>
      </div>
    </aside>
  );
}
