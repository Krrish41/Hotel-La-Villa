// With VITE_API_URL every call goes to that server. Without it the same routes run in the browser (demo mode).
import { useCallback, useEffect, useState } from 'react';
import { DEMO_ADMIN } from '../backend/config.js';
import { demoFetch, resetDemoData } from './demoServer.js';

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const TOKEN_KEY = 'adminToken';

export const DEMO_MODE = API_URL === '';
export { DEMO_ADMIN, resetDemoData };

export const apiFetch = (path, options) => (DEMO_MODE ? demoFetch(path, options) : fetch(API_URL + path, options));

function readToken(token) {
  try {
    return JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    return null;
  }
}

// The manager who is logged in, or null. The server checks the token again on every request.
export function currentAdmin() {
  const content = readToken(localStorage.getItem(TOKEN_KEY) ?? '');
  return content?.exp * 1000 > Date.now() ? content.user : null;
}

export const saveLogin = (token) => localStorage.setItem(TOKEN_KEY, token);

export function logOut() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.hash = '#/login';
}

// Returns the answer of the API, or throws an Error whose message can be shown.
export async function request(path, { method = 'GET', body } = {}) {
  const isAdminPath = path.startsWith('/api/admin/');
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (isAdminPath) headers.Authorization = `Bearer ${localStorage.getItem(TOKEN_KEY)}`;

  let response;
  try {
    response = await apiFetch(path, { method, headers, body: body && JSON.stringify(body) });
  } catch (cause) {
    throw new Error('The server does not answer. Check your connection, then try again.', { cause });
  }
  if (isAdminPath && (response.status === 401 || response.status === 403)) logOut();
  const answer = await response.json();
  if (!response.ok) throw Object.assign(new Error(answer.message), { status: response.status });
  return answer;
}

// Loads `path` now and again every `everyMs`. A path of null loads nothing.
export function useApi(path, everyMs) {
  const [state, setState] = useState({});
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    if (!path) return undefined;
    let current = true;
    const load = async () => {
      try {
        const data = await request(path);
        if (current) setState({ path, data });
      } catch (error) {
        // Rows that are already on the screen stay there while the message is shown.
        if (current) setState((old) => ({ path, data: old.path === path ? old.data : undefined, error: error.message }));
      }
    };
    load();
    const timer = everyMs && setInterval(load, everyMs);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [path, everyMs, round]);

  return state.path === path ? { data: state.data, error: state.error, reload } : { reload };
}
