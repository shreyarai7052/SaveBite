import { firebaseRequest } from '../services/firebaseClient.js';

const TOKEN_KEY = 'savebite_token';

export const USE_FIREBASE = import.meta.env.VITE_USE_FIREBASE === 'true';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  // Route 100% of calls directly to Firebase Auth + Cloud Firestore
  if (USE_FIREBASE) {
    return firebaseRequest(path, { method, body });
  }

  const headers = { 'Content-Type': 'application/json' };
  const activeToken = token ?? getToken();
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Could not reach the server.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const detailMsg = data?.details?.[0]?.message;
    const err = new Error(detailMsg || data?.error || 'Something went wrong.');
    err.status = res.status;
    err.details = data?.details;
    throw err;
  }

  return data;
}

export const api = {
  get: (path) => apiRequest(path),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body }),
  delete: (path) => apiRequest(path, { method: 'DELETE' }),
};
