import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { DEMO_ADMIN } from '../backend/config.js';
import { addDays, formatDate } from '../backend/dates.js';

let saved = new Map();
let blocked = false;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => {
      if (blocked) throw new Error('Storage is blocked');
      saved.set(key, value);
    },
  },
});
const { demoFetch, resetDemoData } = await import('../src/demoServer.js');

const KEY = 'hotel-la-villa-demo-v3';
const inDays = (days) => formatDate(addDays(new Date(), days));
const SUITE = {
  name: 'Test Guest', email: 'guest@example.com', phone: '0000000000', roomType: 'Four Bed Suite',
  checkIn: inDays(60), checkOut: inDays(62), amenities: [1],
};

async function call(method, path, { body, token } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await demoFetch(path, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
const logIn = async () => (await call('POST', '/api/admin-login', { body: DEMO_ADMIN })).body.token;

beforeEach(() => {
  blocked = false;
  saved = new Map();
  resetDemoData();
});

test('a booking is still there after a reload', async () => {
  const { status, body } = await call('POST', '/api/bookings', { body: SUITE });
  assert.equal(status, 201);
  assert.equal(body.totalPrice, 2 * 12000 + 1500);
  assert.ok(JSON.parse(saved.get(KEY)).bookings.some((b) => b.id === body.id && b.customer_name === 'Test Guest'));
});

test('the eleventh suite for the same nights is refused, as on the server', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/api/bookings', { body: SUITE })).status, 201);
  assert.equal((await call('POST', '/api/bookings', { body: SUITE })).status, 409);
});

test('wrong input is refused, as on the server', async () => {
  for (const wrong of [{ name: ' ' }, { email: 'nobody' }, { phone: '12' }, { checkOut: SUITE.checkIn }, { checkIn: inDays(-2) }, { roomType: 'Attic' }]) {
    assert.equal((await call('POST', '/api/bookings', { body: { ...SUITE, ...wrong } })).status, 400, JSON.stringify(wrong));
  }
});

test('the manager pages need the demo login', async () => {
  const path = '/api/admin/bookings';
  assert.equal((await call('POST', '/api/admin-login', { body: { ...DEMO_ADMIN, password: 'wrong' } })).status, 401);
  assert.equal((await call('GET', path)).status, 401);
  assert.equal((await call('GET', path, { token: 'a.b.demo' })).status, 403);

  const token = await logIn();
  assert.equal((await call('GET', path, { token })).status, 200);
  const [head, , signature] = token.split('.');
  const expired = btoa(JSON.stringify({ user: { email: 'x', role: 'admin' }, exp: 1 }));
  const guest = btoa(JSON.stringify({ user: { email: 'x', role: 'guest' }, exp: 9999999999 }));
  assert.equal((await call('GET', path, { token: `${head}.${expired}.${signature}` })).status, 403);
  assert.equal((await call('GET', path, { token: `${head}.${guest}.${signature}` })).status, 403);
});

test('the sample data fits today', async () => {
  const token = await logIn();
  const { body: stats } = await call('GET', '/api/admin/stats', { token });
  assert.ok(stats.arriving.length > 0, 'nobody arrives today');
  assert.ok(stats.leaving.length > 0, 'nobody leaves today');
  assert.ok(stats.nights.every((n) => n.taken > 0), 'a night without guests');
  assert.ok(stats.months.every((m) => m.total > 0), 'a month without income');
  assert.equal(stats.sampleBookings, JSON.parse(saved.get(KEY)).bookings.length);
});

const countBookings = async () => (await call('GET', '/api/admin/bookings', { token: await logIn() })).body.length;

test('damaged data is replaced by the sample data', async () => {
  const before = await countBookings();
  for (const damaged of ['{', 'null', '[]', '{"bookings":3}']) {
    saved.set(KEY, damaged);
    assert.equal(await countBookings(), before);
  }
});

test('sample data from an earlier day is renewed, unless the visitor changed something', async () => {
  const setDay = (seededOn) => saved.set(KEY, JSON.stringify({ ...JSON.parse(saved.get(KEY)), seededOn }));
  const before = await countBookings();
  setDay('2020-01-01');
  assert.equal(await countBookings(), before);
  assert.equal(JSON.parse(saved.get(KEY)).seededOn, inDays(0));

  await call('POST', '/api/bookings', { body: SUITE });
  setDay('2020-01-01');
  assert.equal(await countBookings(), before + 1);
});

test('booking works while the browser blocks storage', async () => {
  blocked = true;
  resetDemoData();
  const before = await countBookings();
  await call('POST', '/api/bookings', { body: SUITE });
  assert.equal(await countBookings(), before + 1);
  blocked = false;
  resetDemoData();
});

test('an unknown path answers 404', async () => {
  assert.equal((await call('GET', '/api/nothing')).status, 404);
});
