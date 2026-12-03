import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Info, Minus, Plus, Star, X, XCircle, AlertTriangle, ChevronLeft, ChevronRight, Eye, EyeOff, Lock, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HOME_BY_ROLE } from '../auth/rbac';
import { CalendarRange, BarChart3, BedDouble, BellRing, Briefcase, Building2, Calculator, CalendarCheck, CalendarClock, CalendarPlus, CalendarX, Car, CheckCircle2, Circle, ClipboardCheck, Clock, ConciergeBell, CreditCard, Crown, DoorOpen, Dumbbell, Footprints, Gem, Globe, Hourglass, Inbox, IndianRupee, KeyRound, LayoutDashboard, Loader, LogIn, LogOut, Percent, PlaneLanding, PlaneTakeoff, Receipt, RotateCcw, ScrollText, SearchX, Send, Settings, ShieldAlert, ShieldCheck, Sparkles as SparklesIcon, UserPlus, UtensilsCrossed, Wallet, Waves, Wifi, Wrench } from 'lucide-react';

// Explicit registry of icons referenced by name (keeps the bundle small)
const ICON_MAP = { CalendarRange, BarChart3, BedDouble, BellRing, Briefcase, Building2, Calculator, CalendarCheck, CalendarClock, CalendarPlus, CalendarX, Car, CheckCircle2, Circle, ClipboardCheck, Clock, ConciergeBell, CreditCard, Crown, DoorOpen, Dumbbell, Footprints, Gem, Globe, Hourglass, Inbox, IndianRupee, KeyRound, LayoutDashboard, Loader, LogIn, LogOut, Percent, PlaneLanding, PlaneTakeoff, Receipt, RotateCcw, ScrollText, SearchX, Send, Settings, ShieldAlert, ShieldCheck, Sparkles: SparklesIcon, UserPlus, UtensilsCrossed, Wallet, Waves, Wifi, Wrench };
import { statusTone } from '../utils/helpers';
import { gate } from '../api/actionGate';
import { useStore } from '../context/storeContext';

export const Icon = ({ name, size = 18, ...rest }) => {
  const C = ICON_MAP[name] || Circle;
  return <C size={size} {...rest} />;
};

/** Stock-photo URLs can be resized by the host, so phones download a smaller file. */
const srcSetFor = (src) => (src?.startsWith('https://images.unsplash.com/') ? [400, 700, 1200].map((w) => `${src.replace(/([?&])w=\d+/, `$1w=${w}`)} ${w}w`).join(', ') : undefined);

/** Image with graceful navy/gold fallback if a remote photo fails to load. */
export function Img({ src, alt = '', className, style, sizes = '(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw' }) {
  const [err, setErr] = useState(false);
  if (err || !src)
    return (
      <div className={className} style={{ ...style, background: 'linear-gradient(135deg,#092647,#123e6e)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D4AF37', width: '100%', height: '100%' }}>
        <Crown size={36} />
      </div>
    );
  return <img src={src} srcSet={srcSetFor(src)} sizes={srcSetFor(src) && sizes} alt={alt} className={className} style={style} loading="lazy" decoding="async" onError={() => setErr(true)} />;
}

/** Logo inside a thin gold ring. size: 'lg' (navbar) | 'sm' (sidebar). */
export const LogoMark = ({ size = 'lg' }) => {
  const logo = useStore()?.hotel?.logo || '/logo.png';
  return (
    <span className={`logo-ring ${size}`}>
      <span className="logo-inner"><img src={logo} alt="Royal Stay" /></span>
    </span>
  );
};

/** Full-screen loader: only the company logo, zooming in and out with a shine passing over it. */
export function LogoLoader({ text = 'Loading…' }) {
  const custom = useStore()?.hotel?.logo;
  // the default logo has a version without a background
  const logo = custom && custom !== '/logo.png' ? custom : '/logo-mark.png';
  const shape = `url("${logo}")`;
  return createPortal(
    <div className="logo-loader" role="status" aria-label={text}>
      <div className="logo-loader-box">
        <span className="logo-loader-ring" />
        <div className="logo-loader-mark">
          <img src={logo} alt="" />
          {/* masked to the logo, so the light only runs over the logo itself */}
          <span className="logo-loader-shine" style={{ maskImage: shape, WebkitMaskImage: shape }} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Logo({ light, compact }) {
  return (
    <Link to="/" className={`brand ${light ? 'light' : ''}`}>
      <LogoMark />
      {!compact && (
        <div>
          <div className="brand-name">Royal Stay</div>
          <div className="brand-sub">Luxury Hotel & Suites</div>
        </div>
      )}
    </Link>
  );
}

export const Badge = ({ children, tone, plain }) => <span className={`badge ${tone || statusTone(children)} ${plain ? 'plain' : ''}`}>{children}</span>;

export function Modal({ open, onClose, title, children, footer, size }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size || ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn-icon btn-ghost" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function StatCard({ icon, label, value, tone = 'navy', delta, deltaUp = true }) {
  return (
    <div className="card stat">
      <div className={`si si-${tone}`}><Icon name={icon} size={22} /></div>
      <div>
        <div className="lbl">{label}</div>
        <div className="val">{value}</div>
        {delta && <div className="delta" style={{ color: deltaUp ? 'var(--success)' : 'var(--error)' }}>{deltaUp ? '▲' : '▼'} {delta}</div>}
      </div>
    </div>
  );
}

/**
 * Back button: returns to the previous screen of the app. When the page was opened directly
 * (bookmark, refresh, new tab) there is no previous screen, so it goes to `fallback` instead.
 */
export function BackButton({ fallback = '/', label, className = '' }) {
  label = label || 'Back';
  const nav = useNavigate();
  const loc = useLocation();
  const go = () => (loc.key !== 'default' ? nav(-1) : nav(fallback));
  return <button type="button" className={`btn-back ${className}`} onClick={go} aria-label={label}><ArrowLeft size={16} /> {label}</button>;
}

/** Staff page title. Shows a Back button on every page except the signed-in person's home page. */
export const PageHead = ({ title, sub, children, back = true, backTo, backLabel }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const home = HOME_BY_ROLE[user?.role] || '/app/dashboard';
  const showBack = back && (pathname !== home || !!backTo);
  return (
    <div className="page-head">
      <div>
        {showBack && <BackButton fallback={backTo || home} label={backLabel} />}
        <h1>{title}</h1>{sub && <p>{sub}</p>}
      </div>
      {children && <div className="row wrap">{children}</div>}
    </div>
  );
};

export const Empty = ({ icon = 'Inbox', title = 'Nothing here yet', text }) => (
  <div className="empty"><Icon name={icon} size={44} /><div className="bold" style={{ color: 'var(--text)' }}>{title}</div>{text && <div className="small mt-8">{text}</div>}</div>
);

export const Tabs = ({ tabs, value, onChange }) => (
  <div className="tabs">{tabs.map((t) => { const v = t.value ?? t; return <button key={v} className={`tab ${value === v ? 'active' : ''}`} onClick={() => onChange(v)}>{t.label ?? t}{t.count != null && <span className="badge b-gray plain" style={{ marginLeft: 6 }}>{t.count}</span>}</button>; })}</div>
);

export const Pills = ({ options, value, onChange }) => (
  <div className="pills">{options.map((o) => <button key={o} className={`pill ${value === o ? 'active' : ''}`} onClick={() => onChange(o)}>{o}</button>)}</div>
);

export const Field = ({ label, error, hint, children, className }) => (
  <div className={`field ${className || ''}`}>
    {label && <label>{label}</label>}
    {children}
    {error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
  </div>
);

/** Password box with a show / hide button. */
export const PasswordInput = ({ invalid, icon = true, label = 'password', ...props }) => {
  const [show, setShow] = useState(false);
  return (
    <div className={icon ? 'input-icon' : ''} style={{ position: 'relative' }}>
      {icon && <Lock size={16} />}
      <input {...props} type={show ? 'text' : 'password'} className={`input ${invalid ? 'invalid' : ''}`} style={{ paddingRight: 42 }} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={`${show ? 'Hide' : 'Show'} ${label}`} aria-pressed={show} title={show ? 'Hide' : 'Show'}
        style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', display: 'inline-flex', padding: 6 }}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
};

export const Stars = ({ n = 5, size = 15 }) => <div className="stars">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={size} fill={i < n ? 'currentColor' : 'none'} />)}</div>;

export const Toggle = ({ on, onClick }) => <button type="button" className={`toggle ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on} />;

export const Qty = ({ value, onChange, min = 0, max = 10 }) => (
  <div className="qty">
    <button type="button" onClick={() => onChange(Math.max(min, value - 1))}><Minus size={14} /></button>
    <span>{value}</span>
    <button type="button" onClick={() => onChange(Math.min(max, value + 1))}><Plus size={14} /></button>
  </div>
);

/* ---------- Toasts (advanced) ----------
   toast(message, type?) or toast({ title, message, type, duration, action: { label, onClick } })
   types: success | error | info | warning — bottom-right stack, countdown bar, pause on hover, swipe/close, max 5. */
const ToastCtx = createContext(() => {});
const TOAST_META = {
  success: { title: 'Success', Icon: CheckCircle2, ms: 4000 },
  error: { title: 'Something went wrong', Icon: XCircle, ms: 6500 },
  info: { title: 'Update', Icon: Info, ms: 5000 },
  warning: { title: 'Attention', Icon: AlertTriangle, ms: 5500 },
};

function ToastItem({ t, onClose }) {
  const meta = TOAST_META[t.type] || TOAST_META.info;
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const remaining = useRef(t.duration || meta.ms);
  const started = useRef(Date.now());
  const close = useCallback(() => { setLeaving(true); setTimeout(() => onClose(t.id), 260); }, [onClose, t.id]);
  useEffect(() => {
    if (paused) return undefined;
    started.current = Date.now();
    const timer = setTimeout(close, remaining.current);
    return () => { clearTimeout(timer); remaining.current -= Date.now() - started.current; };
  }, [paused, close]);
  const { Icon: TIcon } = meta;
  return (
    <div className={`toast2 t-${t.type} ${leaving ? 'leaving' : ''}`} role={t.type === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <span className="t-icon"><TIcon size={20} /></span>
      <div className="t-body">
        <div className="t-title">{t.title || meta.title}{t.count > 1 && <span className="t-count">×{t.count}</span>}</div>
        <div className="t-msg">{t.msg}</div>
        {t.action && <button className="t-action" onClick={() => { t.action.onClick?.(); close(); }}>{t.action.label}</button>}
      </div>
      <button className="t-close" onClick={close} aria-label="Dismiss"><X size={16} /></button>
      <span className="t-bar" style={{ animationDuration: `${t.duration || meta.ms}ms`, animationPlayState: paused ? 'paused' : 'running' }} />
    </div>
  );
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const remove = useCallback((id) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const push = useCallback((input, type = 'success') => {
    const opts = typeof input === 'object' && input !== null ? input : { message: input, type };
    const kind = opts.type || type;
    // A success toast fired right after a server action waits for (and depends on) its result
    if (kind !== 'error' && gate.promise && performance.now() - gate.at < 40) {
      const p = gate.promise;
      gate.promise = null;
      p.then((ok) => ok && push(opts));
      return;
    }
    const msg = String(opts.message ?? opts.msg ?? '').replace(/^🔔s*/, '');
    setItems((x) => {
      const dup = x.find((t) => t.msg === msg && t.type === kind);
      if (dup) return x.map((t) => (t === dup ? { ...t, count: (t.count || 1) + 1, id: Math.random() } : t));
      return [...x, { id: Math.random(), msg, type: kind, title: opts.title, action: opts.action, duration: opts.duration }].slice(-5);
    });
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts2" aria-live="polite">
        {items.map((t) => <ToastItem key={t.id} t={t} onClose={remove} />)}
        {items.length > 1 && <button className="t-clear" onClick={() => setItems([])}>Clear all</button>}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Splits long lists into pages. `const [rows, pager] = usePaged(list)` then render {pager} under the table. */
export function usePaged(list, size = 15) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const at = Math.min(page, pages);
  const pager = list.length > size ? (
    <div className="pager">
      <span>Showing {(at - 1) * size + 1}–{Math.min(at * size, list.length)} of {list.length}</span>
      <div className="row">
        <button type="button" className="btn btn-light btn-sm" disabled={at === 1} onClick={() => setPage(at - 1)}><ChevronLeft size={14} /> Previous</button>
        <span>Page {at} / {pages}</span>
        <button type="button" className="btn btn-light btn-sm" disabled={at === pages} onClick={() => setPage(at + 1)}>Next <ChevronRight size={14} /></button>
      </div>
    </div>
  ) : null;
  return [list.slice((at - 1) * size, at * size), pager];
}

/** Simple client-side CSV "export" to demonstrate Excel export. */
export function exportCSV(filename, rows) {
  if (!rows.length) return;
  const head = Object.keys(rows[0]);
  const csv = [head.join(','), ...rows.map((r) => head.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = filename;
  a.click();
}
