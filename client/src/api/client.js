/**
 * Client HTTP centralizzato per le chiamate REST verso il backend Express.
 * Allega automaticamente l'header Authorization Bearer se presente in localStorage.
 */

const TOKEN_STORAGE_KEY = 'techmate_auth_token';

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

export async function apiGet(path) {
  const res = await fetch(path, {
    headers: buildAuthHeaders({ Accept: 'application/json' }),
  });
  return handleResponse(res);
}

export async function apiPost(path, body) {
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
  const res = await fetch(path, {
    method: 'DELETE',
    headers: buildAuthHeaders({ Accept: 'application/json' }),
  });
  return handleResponse(res);
}

export async function apiPostForm(path, formData) {
  const res = await fetch(path, {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: formData,
  });
  return handleResponse(res);
}
