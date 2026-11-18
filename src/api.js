// Single API client for the whole frontend.
//
//  - REACT_APP_API_URL set   -> every call goes to that backend (e.g. http://localhost:5000).
//  - REACT_APP_API_URL unset -> DEMO MODE: the same endpoints are served in the browser
//                               (see demoServer.js) and data is kept in localStorage.
//                               This is what the GitHub Pages build uses.
import { demoFetch, DEMO_ADMIN } from './demoServer';

const API_URL = (process.env.REACT_APP_API_URL || '').replace(/\/+$/, '');

export const DEMO_MODE = API_URL === '';
export { DEMO_ADMIN };

// Drop-in replacement for fetch(): pass a path such as '/api/bookings'.
export function apiFetch(path, options) {
  return DEMO_MODE ? demoFetch(path, options) : fetch(`${API_URL}${path}`, options);
}

const TOKEN_KEY = 'adminToken';

function tokenExpiry(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(payload));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

// Returns the stored admin token, or null if there is none / it has expired.
export function getAdminToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  const exp = tokenExpiry(token);
  if (exp !== null && exp <= Date.now()) {
    localStorage.removeItem(TOKEN_KEY);
    return null;
  }
  return token;
}
