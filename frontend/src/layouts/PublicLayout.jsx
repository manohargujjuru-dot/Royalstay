import { Suspense, useEffect, useRef, useState } from 'react';
import useDismiss from '../utils/useDismiss';
import { initials } from '../utils/helpers';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Phone, Mail, MapPin, Menu, X, User, LogOut, LayoutDashboard, UserRound, CalendarPlus, Clock, ArrowRight, ArrowUp, ShieldCheck, MessageCircle, CreditCard } from 'lucide-react';
import { Logo, LogoMark } from '../components/ui';
import Splash from '../components/Splash';
import { useAuth } from '../context/AuthContext';
import { useHotel, whatsappLink } from '../utils/hotel';
import { HOME_BY_ROLE } from '../auth/rbac';

const links = [
  ['/', 'Home'], ['/about', 'About'], ['/rooms', 'Rooms & Suites'], ['/facilities', 'Facilities'],
  ['/services', 'Services'], ['/gallery', 'Gallery'], ['/contact', 'Contact'],
];

export default function PublicLayout() {
  const HOTEL = useHotel();
  const [open, setOpen] = useState(false);
  const { user, logout, isStaff } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const isHome = loc.pathname === '/';
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  useEffect(() => setMenu(false), [loc.pathname]);
  useDismiss(menu, () => setMenu(false), [menuRef]);
  // phone / tablet menu: closes on a tap outside, on scroll, on Esc and when a link is tapped
  const navRef = useRef(null);
  const toggleRef = useRef(null);
  useDismiss(open, () => setOpen(false), [navRef, toggleRef]);
  // home page: transparent navbar over the hero image
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  // Inner pages: white navbar at the top, royal blue once the page is scrolled.
  // Two thresholds stop it flickering when the scroll rests near the top.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled((was) => window.scrollY > (was ? 8 : 32));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [loc.pathname]);

  return (
    <>
      <Splash />
      {!isHome &&<div className="topbar-strip hide-sm">
        <div className="container row between">
          <div className="row gap-24">
            <a href={`tel:${HOTEL.phone}`} className="row gap-8"><Phone size={14} /> {HOTEL.phone}</a>
            <a href={`mailto:${HOTEL.email}`} className="row gap-8"><Mail size={14} /> {HOTEL.email}</a>
          </div>
          <div className="row gap-16">
            <span className="row gap-8"><MapPin size={14} /> Banjara Hills, Hyderabad</span>
            <Link to="/staff/login" style={{ color: 'var(--gold)' }}>Staff Portal →</Link>
          </div>
        </div>
      </div>}

      <header className={`navbar ${isHome ? 'overlay' : scrolled ? 'scrolled' : ''}`}>
        <div className="container inner">
          <Logo />
          <nav ref={navRef} className={`nav-links ${open ? 'open' : ''}`}>
            {links.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>{label}</NavLink>)}
          </nav>
          <div className="row gap-8">
            {user ? (
              <div className="acct-menu" ref={menuRef}>
                <button className="nav-avatar signed" onClick={() => setMenu(!menu)} title={user.name} aria-label="Account menu" aria-expanded={menu}>{initials(user.name)}</button>
                {menu && (
                  <div className="acct-pop">
                    <div className="acct-head">
                      <span className="nav-avatar signed">{initials(user.name)}</span>
                      <div style={{ minWidth: 0 }}><b>{user.name}</b><div className="xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div></div>
                    </div>
                    <button onClick={() => { setMenu(false); nav(isStaff ? HOME_BY_ROLE[user.role] : '/account'); }}>{isStaff ? <LayoutDashboard size={16} /> : <User size={16} />} {isStaff ? 'Dashboard' : 'My Bookings'}</button>
                    {!isStaff && <button onClick={() => { setMenu(false); nav('/book'); }}><CalendarPlus size={16} /> New Booking</button>}
                    <button className="danger" onClick={() => { logout(); nav('/'); }}><LogOut size={16} /> Logout</button>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/login" className="nav-avatar" title="Login / Register" aria-label="Login"><UserRound size={20} /></Link>
            )}
            <Link to="/book" className="btn btn-gold btn-sm nav-book">Book Now</Link>
            <button ref={toggleRef} className="btn btn-ghost btn-icon nav-toggle" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Menu'} aria-expanded={open}>{open ? <X /> : <Menu />}</button>
          </div>
        </div>
      </header>

      <main><Suspense fallback={<div className="page-loading" role="status">Loading…</div>}><Outlet /></Suspense></main>

      <footer className="footer">
        <div className="container">
          <div className="footer-cta">
            <div>
              <h3>Your royal stay is a few clicks away</h3>
              <p>Instant confirmation · Unique Booking ID · Free cancellation up to 7 days before check-in</p>
            </div>
            <div className="row wrap">
              <Link to="/book" className="btn btn-gold btn-lg">Book Now <ArrowRight size={17} /></Link>
              <a href={`tel:${HOTEL.phone.replace(/\s/g, '')}`} className="btn btn-lg footer-call"><Phone size={16} /> Call us</a>
            </div>
          </div>

          <div className="footer-grid">
            <div className="footer-brand">
              <div className="row">
                <LogoMark />
                <div>
                  <div className="brand-name">{HOTEL.name}</div>
                  <div className="footer-tag">{HOTEL.tagline}</div>
                </div>
              </div>
              <p>Where timeless hospitality meets modern luxury. Experience the royal treatment in the heart of Hyderabad.</p>
              <div className="footer-social">
                <a href={whatsappLink('Hello Royal Stay, I would like to make an enquiry.')} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp"><MessageCircle size={17} /></a>
                <a href={`mailto:${HOTEL.email}`} aria-label="Email" title="Email"><Mail size={17} /></a>
                <a href={`tel:${HOTEL.phone.replace(/\s/g, '')}`} aria-label="Phone" title="Phone"><Phone size={17} /></a>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(HOTEL.address)}`} target="_blank" rel="noreferrer" aria-label="Google Maps" title="Google Maps"><MapPin size={17} /></a>
              </div>
            </div>
            <nav aria-label="Explore">
              <h4>Explore</h4>
              <ul>{links.slice(1).map(([to, l]) => <li key={to}><Link to={to}>{l}</Link></li>)}</ul>
            </nav>
            <nav aria-label="Guest services">
              <h4>Guest Services</h4>
              <ul>
                <li><Link to="/book">Book a Room</Link></li>
                <li><Link to="/account">My Bookings</Link></li>
                <li><Link to="/login">Login / Register</Link></li>
                <li><Link to="/contact">Location & Map</Link></li>
                <li><Link to="/staff/login">Staff Portal</Link></li>
              </ul>
            </nav>
            <div>
              <h4>Contact</h4>
              <ul className="footer-contact">
                <li><MapPin size={16} /> <span>{HOTEL.address}</span></li>
                <li><Phone size={16} /> <a href={`tel:${HOTEL.phone.replace(/\s/g, '')}`}>{HOTEL.phone}</a></li>
                <li><Mail size={16} /> <a href={`mailto:${HOTEL.email}`}>{HOTEL.email}</a></li>
                <li><Clock size={16} /> <span>Check-in {HOTEL.checkInTime}<br />Check-out {HOTEL.checkOutTime}</span></li>
              </ul>
            </div>
          </div>

          <div className="footer-trust">
            <span><ShieldCheck size={16} /> Secure booking</span>
            <span><CreditCard size={16} /> UPI · Cards · Net Banking · Cash</span>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="container row between wrap">
            <span>© 2026 {HOTEL.name} Hotels. All rights reserved.</span>
            <div className="footer-legal">
              <Link to="/policies/terms">Terms</Link>
              <Link to="/policies/privacy">Privacy</Link>
              <Link to="/policies/cancellation">Cancellation</Link>
              <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top"><ArrowUp size={16} /></button>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
