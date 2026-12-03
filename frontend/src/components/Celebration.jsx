import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const COLORS = ['#D4AF37', '#f7e08b', '#ffffff', '#3B82F6', '#10B981', '#e879a6'];

/** Confetti drawn on a canvas: two bursts from the lower corners and a gentle shower from above. */
function Confetti({ burst }) {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const rand = (a, b) => a + Math.random() * (b - a);
    const piece = (x, y, vx, vy) => ({ x, y, vx, vy, size: rand(6, 12), spin: rand(-0.25, 0.25), angle: rand(0, 6.3), color: COLORS[(Math.random() * COLORS.length) | 0], round: Math.random() < 0.3 });
    const lift = Math.sqrt(h) * 0.62;
    const pieces = [
      ...Array.from({ length: 70 }, () => piece(0, h, rand(2, w / 90), -rand(lift * 0.6, lift))),
      ...Array.from({ length: 70 }, () => piece(w, h, -rand(2, w / 90), -rand(lift * 0.6, lift))),
      ...Array.from({ length: 60 }, () => piece(rand(0, w), rand(-h, 0), rand(-1, 1), rand(1, 4))),
    ];
    let frame;
    let last = performance.now();
    const draw = (now) => {
      const step = Math.min(3, (now - last) / 16.7);
      last = now;
      ctx.clearRect(0, 0, w, h);
      pieces.forEach((p) => {
        p.vy = Math.min(p.vy + 0.22 * step, 4.5);
        p.vx *= 0.99;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.angle += p.spin * step;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2.4, 0, 6.3); ctx.fill(); } else ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [burst]);
  return <canvas ref={ref} className="cele-canvas" aria-hidden="true" />;
}

/**
 * Full-screen success celebration. `stages` are shown one after another:
 * [{ icon, title, highlight, text }]. Click, tap or Esc moves on; it also moves on by itself.
 */
export default function Celebration({ stages, onDone, duration = 4000 }) {
  const [at, setAt] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  const next = () => (at + 1 < stages.length ? setAt(at + 1) : done.current());

  useEffect(() => {
    const timer = setTimeout(next, duration);
    const key = (e) => e.key === 'Escape' && done.current();
    window.addEventListener('keydown', key);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', key); };
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = stages[at];
  return createPortal(
    <div className="cele" role="status" aria-label={s.title}>
      <Confetti burst={at} />
      <div className="cele-card" key={at}>
        <div className="cele-ring"><span>{s.icon}</span></div>
        <h2>{s.title}</h2>
        {s.highlight && <div className="cele-highlight">{s.highlight}</div>}
        {s.text && <p>{s.text}</p>}
        <button type="button" className="btn btn-gold" onClick={next}>{at + 1 < stages.length ? 'Next' : 'Continue'}</button>
      </div>
    </div>,
    document.body,
  );
}
