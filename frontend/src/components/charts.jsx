// Lightweight dependency-free charts. They draw at the card's real width with a fixed height,
// so text stays the same size on every screen.
import { useCallback, useEffect, useState } from 'react';
import '../styles/charts.css';

// Colour-blind-checked series colours, always used in this order.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];
const OTHER = '#9aa4b2';

function useWidth() {
  const [node, setNode] = useState(null);
  const [width, setWidth] = useState(0);
  const ref = useCallback((el) => setNode(el), []);
  useEffect(() => {
    if (!node) return undefined;
    setWidth(node.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return [ref, width];
}

/** Round, whole-number axis steps such as 0, 50, 100, 150. */
function ticks(max) {
  const raw = Math.max(max, 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw && Number.isInteger(s)) || 1);
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, i) => i * step);
}

const Empty = ({ height }) => <div className="empty small" style={{ height, display: 'grid', placeItems: 'center', padding: 0 }}>No data for this period</div>;
const xLabel = (d) => d.m || d.label;

function Tip({ at, width, title, rows }) {
  return (
    <div className="viz-tip" style={{ left: Math.min(Math.max(at, 80), width - 80) }}>
      <b>{title}</b>
      {rows.map((r) => <span key={r.name}><i style={{ background: r.color }} />{r.name}<em>{r.value}</em></span>)}
    </div>
  );
}

function Axes({ steps, y, left, right, format }) {
  return steps.map((t) => (
    <g key={t}>
      <line className={t ? 'viz-grid' : 'viz-base'} x1={left} x2={right} y1={y(t)} y2={y(t)} />
      <text x={left - 8} y={y(t) + 4} textAnchor="end">{format(t)}</text>
    </g>
  ));
}

/** A smooth curve through the points that never overshoots them (monotone cubic). */
function smooth(pts) {
  if (pts.length < 3) return pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a},${b}`).join(' ');
  const slope = pts.slice(1).map(([a, b], i) => (b - pts[i][1]) / (a - pts[i][0] || 1));
  const m = pts.map((_, i) => {
    if (!i) return slope[0];
    if (i === pts.length - 1) return slope[i - 1];
    return slope[i - 1] * slope[i] <= 0 ? 0 : 2 / (1 / slope[i - 1] + 1 / slope[i]);
  });
  return pts.slice(1).reduce((d, [a, b], i) => {
    const h = (a - pts[i][0]) / 3;
    return `${d} C${pts[i][0] + h},${pts[i][1] + m[i] * h} ${a - h},${b - m[i + 1] * h} ${a},${b}`;
  }, `M${pts[0][0]},${pts[0][1]}`);
}

/** Grouped columns. With two or more series the legend switches each one on and off. */
export function BarChart({ data, keys, colors = SERIES, labels = keys, height = 210, format = (v) => v }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const [hidden, setHidden] = useState([]);
  if (!data?.length) return <Empty height={height} />;
  const shown = keys.map((k, i) => ({ k, name: labels[i], color: colors[i] })).filter((s) => !hidden.includes(s.k));
  const toggle = (k) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : h.length < keys.length - 1 ? [...h, k] : h));
  const pad = { l: 48, r: 8, t: 10, b: 24 };
  const steps = ticks(Math.max(...data.flatMap((d) => shown.map((s) => d[s.k]))));
  const top = steps[steps.length - 1];
  const band = Math.max(0, W - pad.l - pad.r) / data.length;
  const bw = Math.min(26, Math.max(3, (band * 0.7) / shown.length - 2));
  const y = (v) => pad.t + (height - pad.t - pad.b) * (1 - Math.max(0, v) / top);
  const every = Math.ceil(46 / (band || 46));
  return (
    <div className="viz" ref={ref}>
      {keys.length > 1 && (
        <div className="viz-legend">
          {keys.map((k, i) => <button type="button" key={k} className={hidden.includes(k) ? 'off' : ''} aria-pressed={!hidden.includes(k)} onClick={() => toggle(k)}><i style={{ background: colors[i] }} />{labels[i]}</button>)}
        </div>
      )}
      {W > 0 && (
        <div className="viz">
          <svg width={W} height={height} role="img" aria-label={labels.join(', ')}>
            <Axes steps={steps} y={y} left={pad.l} right={W - pad.r} format={format} />
            {data.map((d, i) => {
              const start = pad.l + i * band + (band - shown.length * (bw + 2) + 2) / 2;
              return (
                <g key={xLabel(d)}>
                  {shown.map((s, j) => {
                    const h = y(0) - y(d[s.k]);
                    const r = Math.min(4, bw / 2, h);
                    const x = start + j * (bw + 2);
                    return <path key={s.k} className="viz-bar" fill={s.color} opacity={hover === null || hover === i ? 1 : 0.45}
                      d={`M${x},${y(0)}v${r - h}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />;
                  })}
                  {i % every === 0 && <text x={pad.l + i * band + band / 2} y={height - 6} textAnchor="middle">{xLabel(d)}</text>}
                  <rect x={pad.l + i * band} y={0} width={band} height={height} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
                </g>
              );
            })}
          </svg>
          {hover !== null && data[hover] && <Tip at={pad.l + hover * band + band / 2} width={W} title={xLabel(data[hover])} rows={shown.map((s) => ({ name: s.name, color: s.color, value: format(data[hover][s.k]) }))} />}
        </div>
      )}
    </div>
  );
}

/** One measure over time, with a crosshair that follows the pointer. */
export function AreaChart({ data, k, label = k, height = 210, color = SERIES[0], format = (v) => v }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  if (!data?.length) return <Empty height={height} />;
  const pad = { l: 48, r: 14, t: 10, b: 24 };
  const steps = ticks(Math.max(...data.map((d) => d[k])));
  const top = steps[steps.length - 1];
  const span = Math.max(0, W - pad.l - pad.r) / (data.length - 1 || 1);
  const x = (i) => pad.l + i * span;
  const y = (v) => pad.t + (height - pad.t - pad.b) * (1 - Math.max(0, v) / top);
  const line = smooth(data.map((d, i) => [x(i), y(d[k])]));
  const every = Math.ceil(52 / (span || 52));
  const move = (e) => setHover(Math.max(0, Math.min(data.length - 1, Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left - pad.l) / (span || 1)))));
  return (
    <div className="viz" ref={ref}>
      {W > 0 && (
        <svg width={W} height={height} role="img" aria-label={label} onMouseMove={move} onMouseLeave={() => setHover(null)}>
          <Axes steps={steps} y={y} left={pad.l} right={W - pad.r} format={format} />
          <path key={`a${line}`} className="viz-area" d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={color} opacity=".1" />
          <path key={`l${data.length}`} className="viz-line" pathLength="1" d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) => i % every === 0 && <text key={xLabel(d)} x={x(i)} y={height - 6} textAnchor="middle">{xLabel(d)}</text>)}
          {hover !== null && data[hover] && (
            <>
              <line className="viz-base viz-glide" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} />
              <circle className="viz-glide" cx={x(hover)} cy={y(data[hover][k])} r="5" fill={color} stroke="#fff" strokeWidth="2" />
            </>
          )}
        </svg>
      )}
      {hover !== null && data[hover] && <Tip at={x(hover)} width={W} title={xLabel(data[hover])} rows={[{ name: label, color, value: format(data[hover][k]) }]} />}
    </div>
  );
}

/** Parts of a whole. Hover a slice or its name to see its share. */
export function Donut({ segments, size = 150, thickness = 18, center, sub, format = (v) => v }) {
  const [on, setOn] = useState(null);
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (!total) return <Empty height={size} />;
  const r = (size - thickness - 6) / 2;
  const C = 2 * Math.PI * r;
  const focus = segments.find((s) => s.label === on);
  let acc = 0;
  return (
    <div className="viz viz-donut">
      <svg width={size} height={size} role="img" aria-label={sub}>
        {segments.map((s, i) => {
          const len = (Math.max(0, s.value) / total) * C;
          const offset = -acc;
          acc += len;
          if (!len) return null;
          return <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color || SERIES[i] || OTHER}
            strokeWidth={on === s.label ? thickness + 5 : thickness} opacity={on && on !== s.label ? 0.4 : 1}
            strokeDasharray={`${Math.max(0, len - (len < C ? 2 : 0))} ${C}`} strokeDashoffset={offset} transform={`rotate(-90 ${size / 2} ${size / 2})`}
            onMouseEnter={() => setOn(s.label)} onMouseLeave={() => setOn(null)} />;
        })}
        <text className="big" x="50%" y="49%" textAnchor="middle">{focus ? `${Math.round((focus.value / total) * 100)}%` : center ?? format(total)}</text>
        <text x="50%" y="63%" textAnchor="middle">{focus ? focus.label : sub}</text>
      </svg>
      <div className="viz-keys">
        {segments.map((s, i) => (
          <div key={s.label} className={on === s.label ? 'on' : ''} onMouseEnter={() => setOn(s.label)} onMouseLeave={() => setOn(null)}>
            <i style={{ background: s.color || SERIES[i] || OTHER }} /><span>{s.label}</span><b>{format(s.value)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal bars for comparing categories, people or services. */
export function HBarChart({ data, color = SERIES[0], format = (v) => v, max }) {
  if (!data?.some((d) => d.value > 0)) return <Empty height={140} />;
  const top = max || Math.max(...data.map((d) => d.value));
  return (
    <div className="viz viz-rows">
      {data.map((d, i) => (
        <div className="viz-row" style={{ '--i': i }} key={d.label} title={`${d.label}: ${format(d.value)}`}>
          <span>{d.label}</span>
          <div className="viz-track"><div className="viz-fill" style={{ width: `${(Math.max(0, d.value) / top) * 100}%`, background: color }} /></div>
          <b>{format(d.value)}</b>
        </div>
      ))}
    </div>
  );
}
