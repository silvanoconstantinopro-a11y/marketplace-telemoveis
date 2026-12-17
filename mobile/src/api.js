import { API_URL } from './config';
import { storage } from './storage';

let tokens = null;
let onExpire = () => {};
export const setOnExpire = (fn) => { onExpire = fn; };
export const media = (u) => (!u ? null : /^https?:|^data:/.test(u) ? u : API_URL + u);

export async function loadTokens() {
  try { const raw = await storage.get('tokens'); tokens = raw ? JSON.parse(raw) : null; } catch { tokens = null; }
  return tokens;
}
export async function saveTokens(t) {
  tokens = t;
  try { if (t) await storage.set('tokens', JSON.stringify(t)); else await storage.del('tokens'); } catch { /* ignore */ }
}
export const hasSession = () => !!tokens;

export class ApiError extends Error {
  constructor(status, data, fallback) {
    super(data?.erro || fallback || 'Sem ligação ao servidor. Verifique a internet e tente novamente.');
    this.status = status; this.campos = data?.campos;
  }
}

const TIMEOUT_MS = 45000; // servidores gratuitos podem demorar a "acordar"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchTimeout(url, opts) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctrl?.abort(), TIMEOUT_MS);
  try { return await fetch(url, { ...opts, signal: ctrl?.signal }); } finally { clearTimeout(t); }
}

let refreshing = null;
async function refresh() {
  if (!tokens?.refresh_token) return false;
  refreshing ||= fetchTimeout(`${API_URL}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: tokens.refresh_token }) })
    .then(async (r) => { if (!r.ok) return false; const d = await r.json(); await saveTokens({ access_token: d.access_token, refresh_token: d.refresh_token }); return true; })
    .catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}

async function request(method, path, body, retry = true) {
  const tentativas = method === 'GET' ? 3 : 1; // leituras repetem em falhas de rede (ex.: servidor a acordar)
  let res;
  for (let i = 0; i < tentativas; i++) {
    try {
      res = await fetchTimeout(`${API_URL}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(tokens ? { Authorization: `Bearer ${tokens.access_token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (![502, 503, 504].includes(res.status) || i === tentativas - 1) break;
    } catch {
      if (i === tentativas - 1) throw new ApiError(0, null);
    }
    await sleep(1500 * (i + 1));
  }
  if (res.status === 401 && retry && tokens && !path.startsWith('/auth/')) {
    if (await refresh()) return request(method, path, body, false);
    await saveTokens(null); onExpire();
  }
  let data = null; try { data = await res.json(); } catch { /* sem corpo */ }
  if (!res.ok) throw new ApiError(res.status, data, res.status >= 500 ? 'O servidor está indisponível de momento. Tente novamente daqui a pouco.' : undefined);
  return data;
}
export const api = {
  get: (p) => request('GET', p), post: (p, b) => request('POST', p, b ?? {}), put: (p, b) => request('PUT', p, b ?? {}), del: (p) => request('DELETE', p),
};
export const qs = (o) => { const p = Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'); return p ? `?${p}` : ''; };
