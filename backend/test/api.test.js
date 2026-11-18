// backend/test/api.test.js
// Run: npm test            (in-memory store, no MySQL needed)
//      TEST_STORE=mysql TEST_ALLOW_WIPE=1 npm test   (real MySQL from DB_* env; WIPES bookings + feedback)
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { loadConfig } from '../config.js';
import { createApp } from '../app.js';
import { createMemoryStore } from '../store.memory.js';
import { createPool, createMysqlStore } from '../store.mysql.js';
import { buildQuote, normalizeRoomType, nightsBetween } from '../pricing.js';

const ENV = {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-secret-test-secret-123',
  ADMIN_EMAIL: 'admin@test.local',
  ADMIN_PASSWORD: 'test-password',
  CORS_ORIGIN: 'https://allowed.example',
};

const pad = (n) => String(n).padStart(2, '0');
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

let server;
let base;
let store;
let token;
const config = loadConfig(ENV);

async function call(method, path, { body, auth, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (auth) h.Authorization = `Bearer ${auth}`;
  const res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, json, headers: res.headers };
}

const validBooking = (over = {}) => ({
  name: 'Test Guest',
  email: 'guest@example.com',
  phone: '9876543210',
  roomType: 'Double Bed',
  checkIn: day(10),
  checkOut: day(13),
  amenities: [],
  ...over,
});

before(async () => {
  if (process.env.TEST_STORE === 'mysql') {
    assert.equal(process.env.TEST_ALLOW_WIPE, '1', 'Set TEST_ALLOW_WIPE=1 to let the test wipe bookings/feedback tables');
    const pool = createPool(loadConfig({ ...process.env, ...ENV }).db);
    store = createMysqlStore(pool);
    await pool.query('DELETE FROM bookings');
    await pool.query('DELETE FROM feedback');
  } else {
    store = createMemoryStore();
  }
  const app = createApp({ store, config, logger: { error() {} } });
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => server.close(r));
  await store.close();
});

describe('pricing (pure functions)', () => {
  it('normalizes room types, including the legacy Twin Bed Delux spelling', () => {
    assert.equal(normalizeRoomType('Twin Bed Delux'), 'Twin Bed');
    assert.equal(normalizeRoomType('twin bed'), 'Twin Bed');
    assert.equal(normalizeRoomType('Penthouse'), null);
  });
  it('computes nights x rate + amenities', () => {
    const r = buildQuote({ roomType: 'Four Bed Suite', checkIn: '2030-01-01', checkOut: '2030-01-03', amenities: [1, 2, 3, 4] });
    assert.equal(r.ok, true);
    assert.equal(r.quote.nights, 2);
    assert.equal(r.quote.total, 12000 * 2 + 1500 + 800 + 900 + 2000);
  });
  it('rejects bad dates and reversed ranges', () => {
    assert.equal(buildQuote({ roomType: 'Single Bed', checkIn: '2030-02-30', checkOut: '2030-03-02' }).ok, false);
    assert.equal(buildQuote({ roomType: 'Single Bed', checkIn: '2030-01-05', checkOut: '2030-01-05' }).ok, false);
    assert.equal(nightsBetween('2030-01-01', '2030-01-04'), 3);
  });
});

describe('config', () => {
  it('refuses to start in production without secrets', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /JWT_SECRET/);
  });
  it('production config has CORS disabled unless CORS_ORIGIN is set', () => {
    const c = loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(20), ADMIN_EMAIL: 'a@b.c', ADMIN_PASSWORD: 'p' });
    assert.equal(c.corsOrigin, false);
    assert.equal(c.isProd, true);
  });
  it('dev config falls back to labelled dev defaults', () => {
    const c = loadConfig({});
    assert.equal(c.usingDevDefaults, true);
  });
});

describe('health + CORS', () => {
  it('GET /api/health', async () => {
    const r = await call('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'ok');
  });
  it('allows the configured origin only', async () => {
    const ok = await call('GET', '/api/health', { headers: { Origin: 'https://allowed.example' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://allowed.example');
    const bad = await call('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
  });
});

describe('admin login + auth enforcement', () => {
  it('rejects wrong credentials with 401', async () => {
    const r = await call('POST', '/api/admin-login', { body: { email: ENV.ADMIN_EMAIL, password: 'nope' } });
    assert.equal(r.status, 401);
    assert.equal(r.json.success, false);
  });
  it('returns a JWT for the env-configured admin', async () => {
    const r = await call('POST', '/api/admin-login', { body: { email: ENV.ADMIN_EMAIL, password: ENV.ADMIN_PASSWORD } });
    assert.equal(r.status, 200);
    assert.equal(r.json.success, true);
    token = r.json.token;
    const decoded = jwt.verify(token, ENV.JWT_SECRET);
    assert.equal(decoded.user.role, 'admin');
  });
  it('the old hardcoded mock credentials no longer work', async () => {
    const r = await call('POST', '/api/admin-login', { body: { email: 'manager@gmail.com', password: 'admin123' } });
    assert.equal(r.status, 401);
  });

  const adminRoutes = [
    ['GET', '/api/admin/bookings'],
    ['PUT', '/api/admin/bookings/1'],
    ['DELETE', '/api/admin/bookings/1'],
    ['GET', '/api/admin/stats'],
    ['GET', '/api/admin/feedback'],
    ['GET', '/api/admin/amenities/stats'],
    ['GET', '/api/admin/amenities/bookings?amenity=Spa'],
  ];
  it('every admin route returns 401 without a token', async () => {
    for (const [m, p] of adminRoutes) {
      const r = await call(m, p, { body: m === 'PUT' ? { customer_name: 'x' } : undefined });
      assert.equal(r.status, 401, `${m} ${p}`);
    }
  });
  it('every admin route returns 403 for a garbage token', async () => {
    for (const [m, p] of adminRoutes) {
      const r = await call(m, p, { auth: 'not.a.jwt', body: m === 'PUT' ? { customer_name: 'x' } : undefined });
      assert.equal(r.status, 403, `${m} ${p}`);
    }
  });
  it('every admin route returns 403 for a validly signed NON-admin token (role is enforced)', async () => {
    const userToken = jwt.sign({ user: { email: 'guest@example.com', role: 'guest' } }, ENV.JWT_SECRET, { expiresIn: '1h' });
    for (const [m, p] of adminRoutes) {
      const r = await call(m, p, { auth: userToken, body: m === 'PUT' ? { customer_name: 'x' } : undefined });
      assert.equal(r.status, 403, `${m} ${p}`);
    }
  });
  it('rejects an expired admin token and a token signed with another secret', async () => {
    const expired = jwt.sign({ user: { email: 'a', role: 'admin' } }, ENV.JWT_SECRET, { expiresIn: -10 });
    assert.equal((await call('GET', '/api/admin/stats', { auth: expired })).status, 403);
    const forged = jwt.sign({ user: { email: 'a', role: 'admin' } }, 'another-secret-another-secret');
    assert.equal((await call('GET', '/api/admin/stats', { auth: forged })).status, 403);
  });
});

describe('POST /api/bookings', () => {
  it('validates required fields, email, dates, room type and amenities', async () => {
    assert.equal((await call('POST', '/api/bookings', { body: {} })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ email: 'not-an-email' }) })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ checkOut: day(10) }) })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ checkIn: day(13), checkOut: day(10) }) })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ checkIn: '10/12/2030' }) })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ roomType: 'Penthouse' }) })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ amenities: [9] }) })).status, 400);
    assert.equal((await call('POST', '/api/bookings', { body: validBooking({ checkIn: '2001-01-01', checkOut: '2001-01-03' }) })).status, 400);
  });

  it('computes the price on the server (nights x rate + amenities) and ignores the client price', async () => {
    const r = await call('POST', '/api/bookings', { body: validBooking({ amenities: [1, 4], totalPrice: 1 }) });
    assert.equal(r.status, 201);
    assert.equal(r.json.message, 'Booking successful!');
    assert.equal(r.json.nights, 3);
    assert.equal(r.json.totalPrice, 5000 * 3 + 1500 + 2000);
    const list = await call('GET', '/api/admin/bookings', { auth: token });
    const row = list.json.find((b) => b.id === r.json.id);
    assert.equal(Number(row.total_price), 18500);
    assert.deepEqual(row.amenities, [1, 4]);
    assert.equal(row.check_in_date, day(10));
  });

  it('stores the UI spelling "Twin Bed Delux" as "Twin Bed" so availability decrements', async () => {
    const before = (await call('GET', '/api/admin/stats', { auth: token })).json.availability;
    const r = await call('POST', '/api/bookings', {
      body: validBooking({ roomType: 'Twin Bed Delux', checkIn: day(20), checkOut: day(22), amenities: [3] }),
    });
    assert.equal(r.status, 201);
    assert.equal(r.json.roomType, 'Twin Bed');
    assert.equal(r.json.totalPrice, 7000 * 2 + 900);
    const after = (await call('GET', '/api/admin/stats', { auth: token })).json.availability;
    assert.equal(after.byType['Twin Bed'], before.byType['Twin Bed'] - 1);
    assert.equal(after.roomsAvailable, before.roomsAvailable - 1);
    assert.equal(after.staffAvailable, before.staffAvailable - 2);
  });

  it('returns 409 once a room type is sold out for the dates', async () => {
    const dates = { checkIn: day(40), checkOut: day(41) };
    for (let i = 0; i < 10; i++) {
      const r = await call('POST', '/api/bookings', { body: validBooking({ roomType: 'Four Bed Suite', ...dates }) });
      assert.equal(r.status, 201, `booking ${i + 1}`);
    }
    const full = await call('POST', '/api/bookings', { body: validBooking({ roomType: 'Four Bed Suite', ...dates }) });
    assert.equal(full.status, 409);
    // Non-overlapping dates are still bookable.
    const other = await call('POST', '/api/bookings', {
      body: validBooking({ roomType: 'Four Bed Suite', checkIn: day(41), checkOut: day(42) }),
    });
    assert.equal(other.status, 201);
  });
});

describe('POST /api/feedback + admin feedback', () => {
  it('rejects missing/invalid input', async () => {
    assert.equal((await call('POST', '/api/feedback', { body: { name: 'A' } })).status, 400);
    assert.equal((await call('POST', '/api/feedback', { body: { name: 'A', email: 'a@b.co', amenitiesRating: 9, hospitalityRating: 1 } })).status, 400);
  });
  it('stores feedback and lists it for the admin', async () => {
    const r = await call('POST', '/api/feedback', {
      body: { name: 'Fee Dback', email: 'fb@example.com', amenitiesRating: 5, hospitalityRating: 4, comments: 'Lovely stay' },
    });
    assert.equal(r.status, 201);
    const list = await call('GET', '/api/admin/feedback', { auth: token });
    assert.equal(list.status, 200);
    const row = list.json.find((f) => f.email === 'fb@example.com');
    assert.equal(row.amenities_rating, 5);
    assert.equal(row.hospitality_rating, 4);
    assert.equal(row.comments, 'Lovely stay');
  });
});

describe('admin bookings: search, edit, delete', () => {
  let id;
  it('search filters work (name, room type incl. legacy spelling, amenity, check-in)', async () => {
    const created = await call('POST', '/api/bookings', {
      body: validBooking({ name: 'Zed Unique', roomType: 'Single Bed', checkIn: day(60), checkOut: day(61), amenities: [2] }),
    });
    id = created.json.id;
    const byName = await call('GET', '/api/admin/bookings?name=unique', { auth: token });
    assert.equal(byName.json.length, 1);
    assert.equal(byName.json[0].id, id);
    const byRoom = await call('GET', '/api/admin/bookings?roomType=Twin%20Bed', { auth: token });
    assert.ok(byRoom.json.length >= 1 && byRoom.json.every((b) => b.room_type === 'Twin Bed'));
    const byAmenity = await call('GET', '/api/admin/bookings?amenities=Gym&name=Zed', { auth: token });
    assert.equal(byAmenity.json.length, 1);
    const byCheckIn = await call('GET', `/api/admin/bookings?checkIn=${day(60)}`, { auth: token });
    assert.equal(byCheckIn.json.length, 1);
    const none = await call('GET', '/api/admin/bookings?name=does-not-exist', { auth: token });
    assert.deepEqual(none.json, []);
  });

  it('PUT updates whitelisted fields and validates input', async () => {
    const r = await call('PUT', `/api/admin/bookings/${id}`, {
      auth: token,
      body: { customer_name: 'Zed Renamed', total_price: 4321, room_type: 'Double Bed', amenities: [1, 2], id: 999, evil: 'x' },
    });
    assert.equal(r.status, 200);
    const row = (await call('GET', '/api/admin/bookings?name=Renamed', { auth: token })).json[0];
    assert.equal(row.id, id);
    assert.equal(Number(row.total_price), 4321);
    assert.equal(row.room_type, 'Double Bed');
    assert.deepEqual(row.amenities, [1, 2]);
    assert.equal((await call('PUT', `/api/admin/bookings/${id}`, { auth: token, body: { evil: 1 } })).status, 400);
    assert.equal((await call('PUT', `/api/admin/bookings/${id}`, { auth: token, body: { room_type: 'Castle' } })).status, 400);
    assert.equal((await call('PUT', `/api/admin/bookings/${id}`, { auth: token, body: { check_in_date: day(5), check_out_date: day(4) } })).status, 400);
    assert.equal((await call('PUT', '/api/admin/bookings/999999', { auth: token, body: { customer_name: 'x' } })).status, 404);
    assert.equal((await call('PUT', '/api/admin/bookings/abc', { auth: token, body: { customer_name: 'x' } })).status, 400);
  });

  it('DELETE removes the booking, then 404', async () => {
    assert.equal((await call('DELETE', `/api/admin/bookings/${id}`, { auth: token })).status, 200);
    assert.equal((await call('DELETE', `/api/admin/bookings/${id}`, { auth: token })).status, 404);
    const rows = (await call('GET', '/api/admin/bookings?name=Renamed', { auth: token })).json;
    assert.equal(rows.length, 0);
  });
});

describe('admin analytics', () => {
  it('GET /api/admin/stats returns weekly sales split and availability', async () => {
    const r = await call('GET', '/api/admin/stats', { auth: token });
    assert.equal(r.status, 200);
    const { weekly, availability } = r.json;
    assert.ok(weekly.totalSales > 0);
    assert.equal(weekly.totalSales, weekly.roomSales + weekly.amenitiesSales);
    assert.equal(Object.keys(availability.byType).length, 4);
    const sum = Object.values(availability.byType).reduce((a, b) => a + b, 0);
    // Per-type counts are clamped at 0 (future bookings of a sold-out type), so the sum can exceed the global figure.
    assert.ok(sum >= availability.roomsAvailable);
  });

  it('GET /api/admin/amenities/stats totals per amenity', async () => {
    const all = (await call('GET', '/api/admin/bookings', { auth: token })).json;
    const expect = { Spa: 0, Gym: 0, Breakfast: 0, 'Airport Transfer': 0 };
    const names = { 1: 'Spa', 2: 'Gym', 3: 'Breakfast', 4: 'Airport Transfer' };
    const prices = { 1: 1500, 2: 800, 3: 900, 4: 2000 };
    for (const b of all) for (const a of b.amenities) expect[names[a]] += prices[a];
    const r = await call('GET', '/api/admin/amenities/stats', { auth: token });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.breakdown, expect);
    assert.equal(r.json.total, Object.values(expect).reduce((a, b) => a + b, 0));
    assert.ok(r.json.total > 0);
  });

  it('GET /api/admin/amenities/bookings lists bookings for one amenity', async () => {
    const r = await call('GET', '/api/admin/amenities/bookings?amenity=Airport%20Transfer', { auth: token });
    assert.equal(r.status, 200);
    assert.ok(r.json.length >= 1);
    assert.equal(r.json[0].amenity_cost, 2000);
    assert.match(r.json[0].check_in_date, /^\d{4}-\d{2}-\d{2}$/);
    const unknown = await call('GET', '/api/admin/amenities/bookings?amenity=Nope', { auth: token });
    assert.deepEqual(unknown.json, []);
  });
});
