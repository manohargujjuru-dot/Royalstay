import { Suspense, useEffect, useRef, useState } from 'react';
import useDismiss from '../utils/useDismiss';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { Menu, Bell, LogOut, ExternalLink, RotateCcw, PanelLeftClose } from 'lucide-react';
import { Icon, LogoMark } from '../components/ui';
import { useConfirm } from '../components/ConfirmDialog';
import SuggestInput, { bookingSuggestions } from '../components/SuggestInput';
import { CheckoutPopups } from '../components/CheckoutAlerts';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/HotelStore';
import { navFor } from '../auth/rbac';
import { ROLES } from '../data/mock';
import { fmtDateTime, initials, TODAY_LABEL } from '../utils/helpers';

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { notifLog, bookings, act, live, apiMode, loading } = useStore();
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const [closed, setClosed] = useState(() => localStorage.getItem('royalstay-menu') === 'closed');
  const showMenu = (yes) => {
    localStorage.setItem('royalstay-menu', yes ? 'open' : 'closed');
    setClosed(!yes);
    setOpen(yes && window.innerWidth <= 1024);
  };
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { setOpen(false); setBell(false); }, [loc.pathname]);
  // phone / tablet sidebar: closes on a tap outside, on page scroll, on Esc and when a link is tapped
  const sideRef = useRef(null);
  const menuBtnRef = useRef(null);
  useDismiss(open, () => setOpen(false), [sideRef, menuBtnRef]);
  // the notifications panel closes on a click anywhere else, or on Esc
  const bellRef = useRef(null);
  useEffect(() => {
    if (!bell) return undefined;
    const outside = (e) => { if (!bellRef.current.contains(e.target)) setBell(false); };
    const esc = (e) => { if (e.key === 'Escape') setBell(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [bell]);

  const items = navFor(user.role);
  const search = (e) => {
    e.preventDefault();
    const term = q.trim().toLowerCase();
    if (!term) return;
    const hit = bookings.find((b) => b.id.toLowerCase() === term || b.guest.phone === term);
    nav(`/app/bookings?q=${encodeURIComponent(hit ? hit.id : q.trim())}`);
  };
  const canSearch = items.some((i) => i.path === '/app/bookings');

  return (
    <div className={`dash ${closed ? 'menu-closed' : ''}`}>
      <aside ref={sideRef} className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sb-brand">
          <LogoMark size="sm" />
          <div>
            <div className="t">Royal <span>Stay</span></div>
            <div className="xs" style={{ color: '#8094ad' }}>Management Suite</div>
          </div>
          <button type="button" className="sb-close" title="Close menu" aria-label="Close menu" onClick={() => showMenu(false)}><PanelLeftClose size={19} /></button>
        </div>
        <nav>
          {items.filter((n) => n.path).map((n) => (
            <NavLink key={n.path} to={n.path} className="sb-link" onClick={() => setOpen(false)}><Icon name={n.icon} size={18} /> {n.label}</NavLink>
          ))}
          <Link to="/" className="sb-link" onClick={() => setOpen(false)}><ExternalLink size={18} /> View Customer Site</Link>
        </nav>
        <div className="sb-user">
          <div className="avatar">{initials(user.name)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: '#fff', fontWeight: 600, fontSize: 14 }}>{user.name}</div>
            <div className="xs" style={{ color: 'var(--gold)' }}>{ROLES[user.role]}</div>
          </div>
          <button title="Logout" onClick={() => { logout(); nav('/staff/login'); }} style={{ color: '#8094ad' }}><LogOut size={18} /></button>
        </div>
      </aside>
      <div className={`sb-overlay ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      {items.some((i) => i.path === '/app/check-out') && !loading && <CheckoutPopups />}

      <div className="dash-main">
        <header className="dash-top">
          <div className="row" style={{ flex: 1 }}>
            <button ref={menuBtnRef} className="btn btn-ghost btn-icon menu-btn" title="Open menu" aria-label="Open menu" onClick={() => showMenu(true)}><Menu /></button>
            {canSearch && (
              <form onSubmit={search} className="dash-search hide-sm">
                <SuggestInput placeholder="Search Booking ID, guest name or mobile…" value={q} onChange={setQ} items={bookingSuggestions(bookings)}
                  onPick={(it) => { setQ(''); nav(`/app/bookings?q=${encodeURIComponent(it.id)}`); }} />
              </form>
            )}
          </div>
          <div className="row">
            {apiMode && <span className={`live-dot hide-sm ${live ? 'live-on' : 'live-off'}`} title={live ? 'Real-time sync connected' : 'Reconnecting…'}><i />{live ? 'Live' : 'Offline'}</span>}
            <span className="badge b-gold plain hide-sm">Today · {TODAY_LABEL}</span>
            {(!apiMode || user.role === 'super_admin') && <button className="btn btn-ghost btn-icon" title="Reset demo data" onClick={() => ask({ tone: 'danger', title: 'Reset all demo data?', message: 'Every booking, room status, payment and setting goes back to the original demo state. This cannot be undone.', confirmText: 'Reset everything', onConfirm: async () => { await act('RESET'); return true; } })}><RotateCcw size={18} /></button>}
            <div ref={bellRef} style={{ position: 'relative' }}>
              <button className="btn btn-ghost btn-icon" onClick={() => setBell(!bell)} aria-label="Notifications">
                <Bell size={19} />
                <span style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, background: 'var(--error)', borderRadius: '50%' }} />
              </button>
              {bell && (
                <div className="card" style={{ position: 'absolute', right: 0, top: 46, width: 320, zIndex: 50 }}>
                  <div className="card-head"><h3>Recent notifications</h3></div>
                  <div style={{ maxHeight: 320, overflow: 'auto', padding: '4px 18px' }}>
                    {notifLog.slice(0, 6).map((n) => (
                      <div key={n.id} className="list-item small">
                        <div className="avatar sm navy">{initials(n.to)}</div>
                        <div style={{ flex: 1 }}><b>{n.event}</b><div className="muted xs">{n.to} · {n.channel} · {fmtDateTime(n.time)}</div></div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="avatar sm hide-sm">{initials(user.name)}</div>
          </div>
        </header>
        <main className="dash-content">{loading ? <div className="page-loading" role="status">Loading…</div> : <Suspense fallback={<div className="page-loading" role="status">Loading…</div>}><Outlet /></Suspense>}</main>
      </div>
    </div>
  );
}
