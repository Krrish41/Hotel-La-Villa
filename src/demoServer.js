// Demo mode: the routes of the real API (backend/routes.js), with the visitor's localStorage as the database.
import { DEMO_ADMIN } from '../backend/config.js';
import { formatDate } from '../backend/dates.js';
import { createRoutes } from '../backend/routes.js';
import { createSampleData } from '../backend/sample-data.js';
import { createMemoryStore, withSampleRows } from '../backend/store.memory.js';

const STORAGE_KEY = 'hotel-la-villa-demo-v3';
const SIGNATURE = 'demo';

const today = () => formatDate(new Date());
const sampleData = () => ({ ...withSampleRows(createSampleData(new Date())), seededOn: today() });

let unsaved = null; // holds the data while the browser blocks localStorage

function write(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    unsaved = null;
  } catch {
    unsaved = data;
  }
}

function read() {
  if (unsaved) return unsaved;
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const isComplete = Array.isArray(data?.bookings) && Array.isArray(data.feedback);
    // Sample data that the visitor hasn't changed moves along with the calendar.
    if (isComplete && (data.changed || data.seededOn === today())) return data;
  } catch {
    // Blocked or damaged storage: start again with the sample data.
  }
  const data = sampleData();
  write(data);
  return data;
}

export const resetDemoData = () => write(sampleData());

const encode = (content) => btoa(JSON.stringify(content)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');

function login({ email, password }) {
  if (email !== DEMO_ADMIN.email || password !== DEMO_ADMIN.password) {
    return { status: 401, body: { success: false, message: 'Email or password is wrong.' } };
  }
  const content = { user: { email, role: 'admin' }, exp: Math.floor(Date.now() / 1000) + 3600 };
  return { status: 200, body: { success: true, token: `${encode({ alg: 'none' })}.${encode(content)}.${SIGNATURE}` } };
}

// Returns the refusal, or null if the token is good.
function checkToken(token) {
  if (!token) return { status: 401, body: { message: 'Log in first.' } };
  try {
    const [, content, signature] = token.split('.');
    const { user, exp } = JSON.parse(atob(content.replaceAll('-', '+').replaceAll('_', '/')));
    if (signature === SIGNATURE && user.role === 'admin' && exp * 1000 > Date.now()) return null;
  } catch {
    // Not a token of this demo.
  }
  return { status: 403, body: { message: 'The login has expired or is not valid. Log in again.' } };
}

const routes = createRoutes({ store: createMemoryStore({ kind: 'demo', read, write: (data) => write({ ...data, changed: true }) }) }).map((route) => ({
  ...route,
  pattern: new RegExp(`^${route.path.replace(':id', '(?<id>[^/]+)')}$`),
}));

async function answer(path, { method = 'GET', headers = {}, body = '{}' }) {
  const url = new URL(path, 'http://demo.invalid');
  const input = JSON.parse(body);
  if (method === 'POST' && url.pathname === '/api/admin-login') return login(input);

  const route = routes.find((r) => r.method === method && r.pattern.test(url.pathname));
  if (!route) return { status: 404, body: { message: 'Not found.' } };
  const refusal = route.admin && checkToken(headers.Authorization?.split(' ')[1]);
  if (refusal) return refusal;
  const params = url.pathname.match(route.pattern).groups ?? {};
  try {
    return await route.handle({ params, query: Object.fromEntries(url.searchParams), body: input });
  } catch (error) {
    if (!error.status) throw error;
    return { status: error.status, body: { message: error.message } };
  }
}

// Takes the same arguments as fetch and returns a real Response.
export async function demoFetch(path, options = {}) {
  const { status, body } = await answer(path, options);
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
