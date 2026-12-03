import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { DEMO_CUSTOMER, USERS } from '../data/mock';
import { canAccess, STAFF_ROLES } from '../auth/rbac';
import { API_MODE, api, onUnauthorized, session } from '../api/client';

const KEY = 'royalstay-auth';
const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    if (API_MODE) return session.get()?.user || null;
    try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
  });

  const save = (u, token) => {
    setUser(u);
    if (API_MODE) session.set(u ? { user: u, token: token ?? session.token() } : null);
    else u ? localStorage.setItem(KEY, JSON.stringify(u)) : localStorage.removeItem(KEY);
  };
  const logout = () => save(null);
  useEffect(() => (API_MODE ? onUnauthorized(() => save(null)) : undefined), []);

  // ---------------- API mode: real JWT authentication against the FastAPI backend
  const apiAuth = {
    login: async (email, password, mode = 'customer') => {
      try {
        const r = await api.post('/auth/login', { email, password });
        if (mode === 'staff' && r.user.role === 'customer') return { ok: false, error: 'This is a guest account — please use the guest login.' };
        save(r.user, r.accessToken);
        return { ok: true, user: r.user };
      } catch (e) { return { ok: false, error: e.message }; }
    },
    register: async (data) => {
      try {
        const r = await api.post('/auth/register', data);
        save(r.user, r.accessToken);
        return { ok: true, user: r.user, devOtp: r.devOtp };
      } catch (e) { return { ok: false, error: e.message }; }
    },
    verifyOtp: async (email, code) => {
      try { const r = await api.post('/auth/verify', { email, code }); if (user) save(r.user); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },
    requestOtp: async (email, purpose = 'verify') => {
      try { const r = await api.post(purpose === 'reset' ? '/auth/password/forgot' : '/auth/otp/request', { email, purpose }); return { ok: true, devOtp: r.devOtp }; } catch (e) { return { ok: false, error: e.message }; }
    },
    resetPassword: async (email, code, newPassword) => {
      try { await api.post('/auth/password/reset', { email, code, newPassword }); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },
    updateProfile: async (patch) => {
      try { const u = await api.patch('/auth/me', { name: patch.name, phone: patch.phone, address: patch.address, city: patch.city }); save(u); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },
    changePassword: async (currentPassword, newPassword) => {
      try { await api.post('/auth/me/password', { currentPassword, newPassword }); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },
  };

  // ---------------- Mock mode: offline demo (any password ≥ 6 chars)
  const mockAuth = {
    login: async (email, password, mode = 'customer') => {
      if (!email || !password || password.length < 6) return { ok: false, error: 'Please enter a valid email and a password of at least 6 characters.' };
      if (mode === 'staff') {
        const u = USERS.find((x) => x.email.toLowerCase() === email.toLowerCase());
        if (!u) return { ok: false, error: 'No staff account found with this email.' };
        if (u.status !== 'Active') return { ok: false, error: 'This account is inactive. Contact your administrator.' };
        save(u);
        return { ok: true, user: u };
      }
      const u = email.toLowerCase() === DEMO_CUSTOMER.email ? DEMO_CUSTOMER : { ...DEMO_CUSTOMER, id: 'c-' + Date.now(), name: email.split('@')[0].replace(/W/g, ' '), email };
      save(u);
      return { ok: true, user: u };
    },
    register: async (data) => { const u = { ...data, id: 'c-' + Date.now(), role: 'customer', verified: false }; save(u); return { ok: true, user: u }; },
    verifyOtp: async () => { if (user) save({ ...user, verified: true }); return { ok: true }; },
    requestOtp: async () => ({ ok: true }),
    resetPassword: async () => ({ ok: true }),
    updateProfile: async (patch) => { save({ ...user, ...patch }); return { ok: true }; },
    changePassword: async () => ({ ok: true }),
  };

  const auth = API_MODE ? apiAuth : mockAuth;
  return <Ctx.Provider value={{ user, ...auth, logout, isStaff: !!user && STAFF_ROLES.includes(user.role) }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Route guard: requires login, and optionally specific roles / RBAC path check. */
export function RequireAuth({ children, roles, staff }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to={staff ? '/staff/login' : '/login'} state={{ from: loc.pathname + loc.search }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/unauthorized" replace />;
  if (staff && !canAccess(user.role, loc.pathname)) return <Navigate to="/unauthorized" replace />;
  return children;
}
