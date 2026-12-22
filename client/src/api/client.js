/**
 * Client HTTP centralizzato per le chiamate REST verso il backend Express.
 * - In locale (npm run dev / start): invia tutte le richieste al backend Express + SQLite.
 * - Su GitHub Pages (VITE_STATIC_DEMO=true): instrada automaticamente sul motore demo browser-side.
 */

const TOKEN_STORAGE_KEY = 'techmate_auth_token';
export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

function buildAuthHeaders(extra = {}) {
  const token = getStoredToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

async function handleResponse(res) {
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const text = await res.text();
    data = { message: text };
  }

  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `Errore HTTP ${res.status}`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data;
}

async function runStatic(method, path, body) {
  const mod = await import('./staticDemoBackend');
  return mod.handleStaticRequest(method, path, body, getStoredToken());
}

export async function apiGet(path) {
  if (IS_STATIC_DEMO) return runStatic('GET', path, null);
  const res = await fetch(path, {
    headers: buildAuthHeaders({ Accept: 'application/json' }),
  });
  return handleResponse(res);
}

export async function apiPost(path, body) {
  if (IS_STATIC_DEMO) return runStatic('POST', path, body);
  const res = await fetch(path, {
    method: 'POST',
    headers: buildAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify(body),
  });
  return handleResponse(res);
}

export async function apiPatch(path, body) {
  if (IS_STATIC_DEMO) return runStatic('PATCH', path, body);
  const res = await fetch(path, {
    method: 'PATCH',
    headers: buildAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify(body),
  });
  return handleResponse(res);
}

export async function apiDelete(path) {
  if (IS_STATIC_DEMO) return runStatic('DELETE', path, null);
  const res = await fetch(path, {
    method: 'DELETE',
    headers: buildAuthHeaders({ Accept: 'application/json' }),
  });
  return handleResponse(res);
}

export async function apiPostForm(path, formData) {
  if (IS_STATIC_DEMO) return runStatic('POST', path, formData);
  const res = await fetch(path, {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: formData,
  });
  return handleResponse(res);
}
