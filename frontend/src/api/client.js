// ================= Royal Stay API client =================
// API mode (default): talks to the FastAPI backend through the Vite proxy (/api → :8000).
// Mock mode: set VITE_USE_MOCK=true to run the UI fully offline with demo data.

export const API_MODE = import.meta.env.VITE_USE_MOCK !== 'true';
const BASE = import.meta.env.VITE_API_URL || '/api/v1';
const AUTH_KEY = 'royalstay-session';

export const session = {
  get: () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)); } catch { return null; } },
  set: (s) => (s ? localStorage.setItem(AUTH_KEY, JSON.stringify(s)) : localStorage.removeItem(AUTH_KEY)),
  token: () => session.get()?.token,
};

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

const listeners = new Set();
/** Subscribe to auth expiry (401) so the app can log the user out. */
export const onUnauthorized = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function errorMessage(data, status) {
  const d = data?.detail;
  if (Array.isArray(d)) return d.map((e) => `${e.loc?.slice(-1)[0] || 'field'}: ${e.msg}`).join(' · ');
  return d || (status >= 500 ? 'Server error — please try again.' : `Request failed (${status})`);
}

export async function api(path, { method = 'GET', body, form, raw } = {}) {
  const headers = {};
  const token = session.token();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: form || (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError('Cannot reach the Royal Stay server. Is the backend running?', 0);
  }
  if (res.status === 401 && token) listeners.forEach((fn) => fn());
  if (raw && res.ok) return res;
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(errorMessage(data, res.status), res.status);
  if (data === null && res.status !== 204) throw new ApiError('Unexpected response from the server — is the API running and proxied?', 0);
  return data;
}

api.get = (p) => api(p);
api.post = (p, body) => api(p, { method: 'POST', body: body ?? {} });
api.put = (p, body) => api(p, { method: 'PUT', body });
api.patch = (p, body) => api(p, { method: 'PATCH', body });
api.del = (p) => api(p, { method: 'DELETE' });
api.upload = (p, file, field = 'file') => { const f = new FormData(); f.append(field, file); return api(p, { method: 'POST', form: f }); };

/** Fetch an authenticated file (PDF, KYC image, Excel) and open or download it. */
export async function openFile(path, filename) {
  const res = await api(path, { raw: true });
  const url = URL.createObjectURL(await res.blob());
  if (filename) {
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Real-time staff channel. Reconnects automatically; returns a close() function. */
export function connectLive(onEvent, onStatus) {
  let ws, timer, closed = false, ping;
  const open = () => {
    // BASE is either relative ('/api/v1', same host) or the full address of a separately hosted backend
    const root = /^https?:\/\//.test(BASE) ? BASE.replace(/^http/, 'ws') : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${BASE}`;
    ws = new WebSocket(`${root.replace(/\/$/, '')}/ws?token=${encodeURIComponent(session.token() || '')}`);
    ws.onopen = () => { onStatus?.(true); ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25_000); };
    ws.onmessage = (e) => { try { onEvent(JSON.parse(e.data)); } catch { /* ignore */ } };
    ws.onclose = () => { onStatus?.(false); clearInterval(ping); if (!closed) timer = setTimeout(open, 3000); };
  };
  open();
  return () => { closed = true; clearTimeout(timer); clearInterval(ping); ws?.close(); };
}
