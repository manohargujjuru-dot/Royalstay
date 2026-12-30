import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, User, Phone, ArrowLeft, ShieldAlert, ShieldCheck, Crown, KeyRound, CheckCircle2, Compass, Building2, ConciergeBell, Sparkles, BellRing, Calculator } from 'lucide-react';
import { Logo, LogoMark, Field, PasswordInput, useToast } from '../../components/ui';
import { digits, letters, emailError, phoneError, fullNameError, newPasswordError, confirmError, firstErrors } from '../../utils/validate';
import { useAuth } from '../../context/AuthContext';
import { HOME_BY_ROLE } from '../../auth/rbac';
import { ROLES } from '../../data/mock';
import { API_MODE } from '../../api/client';

// Demo helpers (role picker with pre-filled demo logins, demo passwords) show only in local
// development or mock mode — never on the live website.
const SHOW_DEMO = import.meta.env.DEV || !API_MODE;

function AuthShell({ children, title, sub, art, portal = 'Guest Login' }) {
  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <Logo light />
        <div>
          <h2>{art || <>Where every guest is treated like <em className="gold-text">royalty</em>.</>}</h2>
          <p style={{ color: '#cbd5e1', marginTop: 16, maxWidth: 440 }}>Manage your bookings, explore rooms in 360°, and enjoy exclusive member offers at Royal Stay.</p>
        </div>
        <div className="row gap-24 small" style={{ color: '#cbd5e1' }}>
          <span className="row gap-8"><ShieldCheck size={16} color="var(--gold)" /> Secure sign-in</span>
          <span className="row gap-8"><Crown size={16} color="var(--gold)" /> Member benefits</span>
        </div>
      </div>
      <div className="auth-form">
        {/* phones & tablets: the photo panel is hidden, so the hotel's name and logo head the form */}
        <Link to="/" className="auth-mhead" aria-label="Royal Stay home">
          <LogoMark size="lg" />
          <span className="auth-mhead-name">Royal <em>Stay</em></span>
          <span className="auth-mhead-sub">Luxury Hotel &amp; Suites</span>
          <span className="auth-mhead-chip">{portal === 'Staff Portal' ? <ShieldCheck size={13} /> : <Crown size={13} />} {portal}</span>
        </Link>
        <div className="box">
          <h1>{title}</h1>
          {sub && <p className="muted mb-24">{sub}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

// One-click demo logins: click an icon and its email + password are typed into the form.
const DEMO_LOGINS = [
  { key: 'guest', label: 'Guest', Icon: User, email: 'guest@royalstay.com', password: 'Guest@123' },
  { key: 'super_admin', label: 'Super Admin', Icon: Crown, email: 'superadmin@royalstay.com', password: 'staff@123' },
  { key: 'admin', label: 'Manager', Icon: Building2, email: 'manager@royalstay.com', password: 'staff@123' },
  { key: 'receptionist', label: 'Reception', Icon: ConciergeBell, email: 'reception@royalstay.com', password: 'staff@123' },
  { key: 'housekeeping', label: 'Housekeeping', Icon: Sparkles, email: 'housekeeping@royalstay.com', password: 'staff@123' },
  { key: 'service', label: 'Service', Icon: BellRing, email: 'service@royalstay.com', password: 'staff@123' },
  { key: 'accounts', label: 'Accounts', Icon: Calculator, email: 'accounts@royalstay.com', password: 'staff@123' },
];

function DemoLogins({ email, onPick }) {
  if (!SHOW_DEMO) return null;
  return (
    <div className="demo-logins" role="group" aria-label="Demo logins">
      <div className="demo-icons">
        {DEMO_LOGINS.map(({ key, label, Icon: Ic, email: em, password }) => (
          <button key={key} type="button" title={`${label}: ${em}`} aria-label={`Fill ${label} login`}
            className={`demo-icon ${email === em ? 'selected' : ''}`} onClick={() => onPick({ email: em, password })}>
            <span className="di"><Ic size={14} /></span><span className="dl">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const signInErrors = (f) => firstErrors({
  email: emailError(f.email.trim(), true),
  password: f.password ? '' : 'Enter your password',
});

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [f, setF] = useState({ email: 'guest@royalstay.com', password: 'Guest@123', remember: true });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const change = (k) => (ev) => { setF({ ...f, [k]: ev.target.value }); setErrs({ ...errs, [k]: '' }); };
  const submit = async (e) => {
    e.preventDefault();
    const found = signInErrors(f);
    setErrs(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const r = await login(f.email.trim(), f.password, 'customer');
    setBusy(false);
    if (!r.ok) return setErrs({ password: r.error });
    toast(`Welcome back, ${r.user.name.split(' ')[0]}!`);
    nav(r.user.role !== 'customer' ? HOME_BY_ROLE[r.user.role] : loc.state?.from || '/account', { replace: true });
  };
  return (
    <AuthShell title="Welcome back" sub="Sign in to manage your bookings">
      <form onSubmit={submit} className="col gap-16" noValidate>
        <Field label="Email" error={errs.email}><div className="input-icon"><Mail size={16} /><input className={`input ${errs.email ? 'invalid' : ''}`} type="email" autoComplete="username" value={f.email} onChange={change('email')} /></div></Field>
        <Field label="Password" error={errs.password}><PasswordInput placeholder="••••••••" autoComplete="current-password" value={f.password} onChange={change('password')} invalid={errs.password} /></Field>
        <div className="row between">
          <label className="check small"><input type="checkbox" checked={f.remember} onChange={(e) => setF({ ...f, remember: e.target.checked })} /> Remember me</label>
          <Link to="/forgot-password" className="small gold bold">Forgot password?</Link>
        </div>
        <button className="btn btn-primary btn-lg w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
      <p className="center small mt-24">New to Royal Stay? <Link to="/register" className="gold bold">Create an account</Link></p>
      <DemoLogins email={f.email} onPick={(c) => { setF({ ...f, ...c }); setErrs({}); }} />
      {SHOW_DEMO && <div className="notice xs mt-16">Demo guest: guest@royalstay.com / {API_MODE ? 'Guest@123' : 'any password (6+ chars)'}</div>}
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', confirm: '', agree: false });
  const [e, setE] = useState({});
  const clean = { name: letters, phone: (v) => digits(v, 10) };
  const set = (k) => (ev) => { setF({ ...f, [k]: clean[k] ? clean[k](ev.target.value) : ev.target.value }); setE({ ...e, [k]: '' }); };
  const strength = [/.{8,}/, /\d/, /[A-Z]/, /[^\w]/].filter((r) => r.test(f.password)).length;
  const submit = async (ev) => {
    ev.preventDefault();
    const er = firstErrors({
      name: fullNameError(f.name),
      email: emailError(f.email.trim(), true),
      phone: phoneError(f.phone),
      password: newPasswordError(f.password),
      confirm: confirmError(f.password, f.confirm),
      agree: f.agree ? '' : 'You must accept the terms',
    });
    setE(er);
    if (Object.keys(er).length) return;
    const r = await register({ name: f.name.trim(), email: f.email.trim(), phone: f.phone, password: f.password });
    if (!r.ok) return setE({ email: r.error });
    nav('/verify', { state: { to: f.phone, email: f.email, devOtp: r.devOtp, next: '/account' } });
  };
  return (
    <AuthShell portal="Guest Registration" title="Create your account" sub="Join Royal Stay for faster bookings and exclusive offers" art={<>Begin your <em>royal</em> journey with us.</>}>
      <form onSubmit={submit} className="col gap-16" noValidate>
        <Field label="Full Name" error={e.name}><div className="input-icon"><User size={16} /><input className={`input ${e.name ? 'invalid' : ''}`} value={f.name} onChange={set('name')} /></div></Field>
        <div className="form-grid">
          <Field label="Email" error={e.email}><div className="input-icon"><Mail size={16} /><input className={`input ${e.email ? 'invalid' : ''}`} value={f.email} onChange={set('email')} /></div></Field>
          <Field label="Mobile" error={e.phone}><div className="input-icon"><Phone size={16} /><input className={`input ${e.phone ? 'invalid' : ''}`} maxLength={10} value={f.phone} onChange={set('phone')} /></div></Field>
        </div>
        <Field label="Password" error={e.password}>
          <PasswordInput placeholder="At least 8 characters" autoComplete="new-password" value={f.password} onChange={set('password')} invalid={e.password} />
          <div className="row gap-4 mt-8">{[0, 1, 2, 3].map((i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 4, background: i < strength ? ['#EF4444', '#F59E0B', '#D4AF37', '#10B981'][strength - 1] : '#E5E7EB' }} />)}</div>
        </Field>
        <Field label="Confirm Password" error={e.confirm}><PasswordInput placeholder="Type it again" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} invalid={e.confirm} /></Field>
        <label className="check small"><input type="checkbox" checked={f.agree} onChange={(ev) => { setF({ ...f, agree: ev.target.checked }); setE({ ...e, agree: '' }); }} /> I agree to the <Link to="/policies/terms" className="gold">Terms</Link> & <Link to="/policies/privacy" className="gold">Privacy Policy</Link></label>
        {e.agree && <span className="err">{e.agree}</span>}
        <button className="btn btn-primary btn-lg w-full">Create Account</button>
      </form>
      <p className="center small mt-24">Already have an account? <Link to="/login" className="gold bold">Sign in</Link></p>
    </AuthShell>
  );
}

function OtpInput({ value, onChange }) {
  const refs = useRef([]);
  const upd = (i, v) => {
    if (!/^\d?$/.test(v)) return;
    const arr = value.split('');
    arr[i] = v;
    onChange(arr.join('').slice(0, 6));
    if (v && i < 5) refs.current[i + 1]?.focus();
  };
  return (
    <div className="otp">
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => (refs.current[i] = el)} maxLength={1} value={value[i] || ''} onChange={(e) => upd(i, e.target.value)} onKeyDown={(e) => e.key === 'Backspace' && !value[i] && i > 0 && refs.current[i - 1]?.focus()} inputMode="numeric" />
      ))}
    </div>
  );
}

export function VerifyOtp() {
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const { verifyOtp, requestOtp, user } = useAuth();
  const email = loc.state?.email || user?.email || '';
  const [devOtp, setDevOtp] = useState(loc.state?.devOtp || '');
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (otp.length !== 6) return setErr('Enter the 6-digit code');
    const r = await verifyOtp(email, otp);
    if (!r.ok) return setErr(r.error);
    toast('Account verified successfully!');
    nav(loc.state?.next || '/account');
  };
  const resend = async () => { const r = await requestOtp(email, 'verify'); if (r.devOtp) setDevOtp(r.devOtp); toast('A new code has been sent', 'info'); };
  return (
    <AuthShell portal="Verification" title="Verify your mobile" sub={`Enter the 6-digit code sent to +91 ${loc.state?.to || 'XXXXXXXXXX'} and your email`}>
      <form onSubmit={submit} className="col gap-24">
        <OtpInput value={otp} onChange={setOtp} />
        {err && <div className="err center">{err}</div>}
        <button className="btn btn-primary btn-lg w-full">Verify & Continue</button>
      </form>
      <p className="center small mt-24">Didn't receive it? <button className="gold bold" onClick={resend}>Resend OTP</button></p>
      <div className="notice xs mt-16">{API_MODE ? (devOtp ? <>Demo mode — your code is <b>{devOtp}</b> (also printed in the backend console)</> : 'The code was sent by email / SMS (printed in the backend console in demo mode).') : 'Demo: enter any 6 digits'}</div>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const toast = useToast();
  const { requestOtp, resetPassword } = useAuth();
  const [devOtp, setDevOtp] = useState('');
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [pw, setPw] = useState({ a: '', b: '' });
  const [err, setErr] = useState('');
  const [pwErrs, setPwErrs] = useState({});
  const go = async (e) => {
    e.preventDefault();
    setErr('');
    if (step === 0) {
      if (emailError(email.trim(), true)) return setErr(emailError(email.trim(), true));
      const r = await requestOtp(email, 'reset');
      if (!r.ok) return setErr(r.error);
      setDevOtp(r.devOtp || '');
      toast('Reset code sent', 'info');
      setStep(1);
    } else if (step === 1) { if (otp.length !== 6) return setErr('Enter the 6-digit code'); setStep(2); }
    else if (step === 2) {
      const found = firstErrors({ a: newPasswordError(pw.a), b: confirmError(pw.a, pw.b) });
      setPwErrs(found);
      if (Object.keys(found).length) return;
      const r = await resetPassword(email, otp, pw.a);
      if (!r.ok) { setErr(r.error); return setStep(1); }
      setStep(3);
    }
  };
  return (
    <AuthShell portal="Account Recovery" title={['Forgot password?', 'Enter reset code', 'Set new password', 'Password reset!'][step]} sub={['No worries — we\'ll send you a reset code.', `We sent a 6-digit code to ${email}`, 'Choose a strong password you haven\'t used before.', ''][step]}>
      {step < 3 ? (
        <form onSubmit={go} className="col gap-16" noValidate>
          {step === 0 && <Field label="Registered Email" error={err}><div className="input-icon"><Mail size={16} /><input className={`input ${err ? 'invalid' : ''}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} /></div></Field>}
          {step === 1 && <><OtpInput value={otp} onChange={setOtp} />{devOtp && <div className="notice xs">Demo mode — your code is <b>{devOtp}</b></div>}</>}
          {step === 2 && <><Field label="New Password" hint="At least 8 characters, with a letter and a number" error={pwErrs.a}><PasswordInput autoComplete="new-password" value={pw.a} invalid={pwErrs.a} onChange={(e) => { setPw({ ...pw, a: e.target.value }); setPwErrs({ ...pwErrs, a: '' }); }} /></Field><Field label="Confirm Password" error={pwErrs.b}><PasswordInput autoComplete="new-password" value={pw.b} invalid={pwErrs.b} onChange={(e) => { setPw({ ...pw, b: e.target.value }); setPwErrs({ ...pwErrs, b: '' }); }} /></Field></>}
          {err && step > 0 && <div className="err">{err}</div>}
          <button className="btn btn-primary btn-lg w-full"><KeyRound size={16} /> {['Send Reset Code', 'Verify Code', 'Reset Password'][step]}</button>
        </form>
      ) : (
        <div className="center">
          <div className="icon-circle"><CheckCircle2 size={40} /></div>
          <p className="muted mt-16">Your password has been updated. You can now sign in with your new password.</p>
          <button className="btn btn-primary btn-lg w-full mt-24" onClick={() => nav('/login')}>Back to Sign In</button>
        </div>
      )}
      {step < 3 && <p className="center small mt-24"><Link to="/login" className="row gap-8 navy bold" style={{ justifyContent: 'center' }}><ArrowLeft size={15} /> Back to sign in</Link></p>}
    </AuthShell>
  );
}

export function StaffLogin() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [f, setF] = useState(SHOW_DEMO ? { email: 'reception@royalstay.com', password: 'staff@123' } : { email: '', password: '' });
  const [errs, setErrs] = useState({});
  const change = (k) => (ev) => { setF({ ...f, [k]: ev.target.value }); setErrs({ ...errs, [k]: '' }); };
  const submit = async (e) => {
    e.preventDefault();
    const found = signInErrors(f);
    setErrs(found);
    if (Object.keys(found).length) return;
    const r = await login(f.email.trim(), f.password, 'staff');
    if (!r.ok) return setErrs({ password: r.error });
    toast(`Signed in as ${ROLES[r.user.role]}`);
    const from = loc.state?.from;
    nav(from && from.startsWith('/app') ? from : HOME_BY_ROLE[r.user.role], { replace: true });
  };
  return (
    <AuthShell portal="Staff Portal" title="Staff Portal" sub="Sign in to the Royal Stay management suite" art={<>Run the hotel with <em>royal</em> precision.</>}>
      <form onSubmit={submit} className="col gap-16" noValidate>
        <Field label="Staff Email" error={errs.email}><div className="input-icon"><Mail size={16} /><input className={`input ${errs.email ? 'invalid' : ''}`} type="email" autoComplete="username" value={f.email} onChange={change('email')} /></div></Field>
        <Field label="Password" error={errs.password}><PasswordInput placeholder="••••••••" autoComplete="current-password" value={f.password} onChange={change('password')} invalid={errs.password} /></Field>
        <button className="btn btn-primary btn-lg w-full"><ShieldCheck size={17} /> Secure Sign In</button>
      </form>
      <DemoLogins email={f.email} onPick={(c) => { setF({ ...f, ...c }); setErrs({}); }} />
      <p className="center small mt-16"><Link to="/" className="navy bold">← Back to website</Link></p>
    </AuthShell>
  );
}

export function Unauthorized() {
  const { user } = useAuth();
  return (
    <div className="auth-form" style={{ minHeight: '100vh' }}>
      <div className="box center">
        <div className="icon-circle" style={{ background: '#fee2e2', color: 'var(--error)' }}><ShieldAlert size={40} /></div>
        <h1 className="mt-16">Access Denied</h1>
        <p className="muted mt-8">Your role {user && <b>({ROLES[user.role]})</b>} does not have permission to view this page. Contact your administrator if you believe this is a mistake.</p>
        <div className="row mt-24" style={{ justifyContent: 'center' }}>
          <Link to={user ? HOME_BY_ROLE[user.role] : '/'} className="btn btn-primary">Go to my dashboard</Link>
          <Link to="/" className="btn btn-light">Home</Link>
        </div>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="auth-form" style={{ minHeight: '100vh' }}>
      <div className="box center">
        <img src="/logo.png" alt="" style={{ width: 110, margin: '0 auto' }} />
        <h1 className="serif mt-16" style={{ fontSize: 64 }}>404</h1>
        <p className="muted">The page you're looking for has checked out.</p>
        <Link to="/" className="btn btn-gold mt-24"><Compass size={16} /> Return Home</Link>
      </div>
    </div>
  );
}
