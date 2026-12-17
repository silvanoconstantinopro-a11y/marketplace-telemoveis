const BASE = import.meta.env.VITE_API_URL || '';
let tokens = JSON.parse(localStorage.getItem('tokens') || 'null');

export const getTokens = () => tokens;
export function setTokens(t) {
  tokens = t;
  if (t) localStorage.setItem('tokens', JSON.stringify(t)); else localStorage.removeItem('tokens');
}
export const media = (u) => (!u ? null : /^https?:/.test(u) ? u : BASE + u);

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.erro || 'Erro de comunicação com o servidor.');
    this.status = status; this.campos = data?.campos;
  }
}

let refreshing = null;
async function refresh() {
  if (!tokens?.refresh_token) return false;
  refreshing ||= fetch(`${BASE}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: tokens.refresh_token }) })
    .then(async (r) => { if (!r.ok) return false; const d = await r.json(); setTokens({ access_token: d.access_token, refresh_token: d.refresh_token }); return true; })
    .catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}

async function request(method, path, body, retry = true) {
  const isForm = body instanceof FormData;
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { ...(isForm || body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(tokens ? { Authorization: `Bearer ${tokens.access_token}` } : {}) },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  if (res.status === 401 && retry && tokens && !path.startsWith('/auth/')) {
    if (await refresh()) return request(method, path, body, false);
    setTokens(null); window.dispatchEvent(new Event('sessao-expirada'));
  }
  let data = null;
  try { data = await res.json(); } catch { /* sem corpo */ }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  get: (p) => request('GET', p), post: (p, b) => request('POST', p, b ?? {}), put: (p, b) => request('PUT', p, b ?? {}),
  patch: (p, b) => request('PATCH', p, b ?? {}), del: (p) => request('DELETE', p),
  upload: async (file, publico = false) => {
    const fd = new FormData(); fd.append('file', file);
    return request('POST', publico ? '/uploads/public' : '/uploads', fd);
  },
};
