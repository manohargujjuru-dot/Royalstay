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
  // notifications already read, remembered per signed-in user in this browser
  const readKey = `royalstay-read-notifs-${user.email || user.id || user.role}`;
  const [readIds, setReadIds] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(readKey) || '[]')); } catch { return new Set(); } });
  const saveRead = (set) => { setReadIds(set); localStorage.setItem(readKey, JSON.stringify([...set].slice(-300))); };
  // each role's bell shows only what concerns that role (managers see everything)
  const forMe = (n) => {
    const ev = (n.event || '').toLowerCase();
    if (n.to === user.name) return true; // anything addressed to this person
    switch (user.role) {
      case 'housekeeping': return /room booked|clean|housekeeping/.test(ev);
      case 'service': return /service|task/.test(ev);
      case 'accounts': return /payment|refund|cancel/.test(ev);
      case 'receptionist': return !/staff account|otp/.test(ev);
      default: return true; // super_admin, admin
    }
  };
  const myNotifs = notifLog.filter(forMe);
  const unread = myNotifs.filter((n) => !readIds.has(String(n.id))).length;
  const markAllRead = () => saveRead(new Set([...readIds, ...myNotifs.map((n) => String(n.id))]));
  const markRead = (id) => { if (!readIds.has(String(id))) saveRead(new Set([...readIds, String(id)])); };
  // where a notification leads: the page for its topic (and the booking it is about), if this role may open it
  const targetFor = (n) => {
    const ev = (n.event || '').toLowerCase();
    const code = ((n.msg || '').match(/RS-\d{4}-\d+/) || [])[0];
    const base = /clean|housekeeping|room booked/.test(ev) ? '/app/housekeeping'
      : /service|task/.test(ev) ? '/app/service-tasks'
      : /payment/.test(ev) ? '/app/payments'
      : /check-in/.test(ev) ? '/app/check-in'
      : /check-out|invoice/.test(ev) ? '/app/check-out'
      : /enquiry/.test(ev) ? '/app/notifications'
      : /booking/.test(ev) ? '/app/bookings' : '/app/notifications';
    const allowed = (path) => items.some((i) => i.path === path);
    if (!allowed(base)) return code && allowed('/app/bookings') ? `/app/bookings?q=${encodeURIComponent(code)}` : null;
    return base === '/app/bookings' && code ? `${base}?q=${encodeURIComponent(code)}` : base;
  };
  const openNotif = (n) => { markRead(n.id); const to = targetFor(n); if (to) { setBell(false); nav(to); } };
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
          <button title="Logout" onClick={() => { logout(); nav('/admin'); }} style={{ color: '#8094ad' }}><LogOut size={18} /></button>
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
                {unread > 0 && <span title={`${unread} unread`} style={{ position: 'absolute', top: 1, right: 0, minWidth: 18, height: 18, padding: '0 5px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--error)', color: '#fff', fontSize: 10.5, fontWeight: 700, lineHeight: 1, borderRadius: 9, border: '2px solid #fff' }}>{unread > 99 ? '99+' : unread}</span>}
              </button>
              {bell && (
                <div className="card" style={{ position: 'absolute', right: 0, top: 46, width: 320, zIndex: 50 }}>
                  <div className="card-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <h3>Recent notifications</h3>
                    <button type="button" className="gold bold xs" disabled={unread === 0} style={{ opacity: unread === 0 ? 0.45 : 1 }} onClick={markAllRead}>Mark all as read</button>
                  </div>
                  <div style={{ maxHeight: 320, overflow: 'auto', padding: '4px 18px' }}>
                    {myNotifs.length === 0 && <div className="muted small" style={{ padding: '14px 0' }}>No notifications yet.</div>}
                    {myNotifs.slice(0, 6).map((n) => (
                      <div key={n.id} className="list-item small" onClick={() => openNotif(n)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openNotif(n)} style={{ cursor: 'pointer', opacity: readIds.has(String(n.id)) ? 0.6 : 1 }}>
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
