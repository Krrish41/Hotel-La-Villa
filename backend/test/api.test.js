// npm test                                         in-memory store
// TEST_STORE=mysql TEST_ALLOW_WIPE=1 npm test     MySQL from the DB_* variables, empties both tables first
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import { DEMO_ADMIN, loadConfig } from '../config.js';
import { ROOMS, ROOM_CAPACITY, assignRooms, busiestNight } from '../pricing.js';
import { createSampleData } from '../sample-data.js';
import { createMemoryStore } from '../store.memory.js';
import { createMysqlStore, createPool } from '../store.mysql.js';

const useMysql = process.env.TEST_STORE === 'mysql';
const ENV = {
  JWT_SECRET: 'test-secret-with-more-than-32-characters',
  ADMIN_EMAIL: 'admin@test.example',
  ADMIN_PASSWORD: 'test-password',
  CORS_ORIGIN: 'https://allowed.example',
};
const config = loadConfig({ ...process.env, ...ENV });
const NOW = new Date(2027, 2, 10, 12, 0, 0); // 10 March 2027, noon

let store;
let pool;
let server;
let base;

const listen = (app) =>
  new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
const urlOf = (s) => `http://127.0.0.1:${s.address().port}`;

async function call(method, path, { body, token, headers = {}, to = base } = {}) {
  const res = await fetch(to + path, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const sign = (user, secret = ENV.JWT_SECRET, options = { expiresIn: '1h' }) => jwt.sign({ user }, secret, options);
const admin = sign({ email: ENV.ADMIN_EMAIL, role: 'admin' });

const stay = (changes = {}) => ({
  name: 'Zoë Fernandes',
  email: 'zoe@example.com',
  phone: '98765 43210',
  roomType: 'Double Bed',
  checkIn: '2027-03-20',
  checkOut: '2027-03-23',
  amenities: [],
  ...changes,
});
const book = (changes) => call('POST', '/api/bookings', { body: stay(changes) });
const bookings = async (query = '') => (await call('GET', `/api/admin/bookings${query}`, { token: admin })).body;
const edit = (id, body) => call('PUT', `/api/admin/bookings/${id}`, { token: admin, body });
const fillSuites = (count, changes = {}) =>
  Promise.all(Array.from({ length: count }, () => book({ roomType: 'Four Bed Suite', ...changes })));

before(() => {
  if (useMysql) {
    assert.equal(process.env.TEST_ALLOW_WIPE, '1', 'Set TEST_ALLOW_WIPE=1 to let the tests empty the tables');
    pool = createPool(config.db);
  }
});
beforeEach(async () => {
  if (useMysql) {
    await pool.query('DELETE FROM bookings');
    await pool.query('DELETE FROM feedback');
  }
  store = useMysql ? createMysqlStore(pool) : createMemoryStore();
  server?.close();
  server = await listen(createApp({ store, config, clock: () => NOW, logger: { error() {} } }));
  base = urlOf(server);
});
after(async () => {
  server.close();
  await pool?.end();
});

describe('booking', () => {
  it('is priced by the server, whatever total the browser sends', async () => {
    const res = await book({ amenities: [4, 1, 1], totalPrice: 1 });

    assert.equal(res.status, 201);
    assert.equal(res.body.nights, 3);
    assert.equal(res.body.totalPrice, 18500);
    const [saved] = await bookings();
    assert.equal(saved.total_price, 18500);
    assert.deepEqual(saved.amenities, [1, 4]);
    assert.equal(saved.customer_name, 'Zoë Fernandes');
    assert.equal(saved.booking_date, '2027-03-10 12:00:00');
  });

  it('costs the nightly rate of its room type', async () => {
    const oneNight = { checkIn: '2027-02-28', checkOut: '2027-03-01' };
    const app = await listen(createApp({ store, config, clock: () => new Date(2027, 1, 28), logger: console }));
    const price = async (roomType) =>
      (await call('POST', '/api/bookings', { to: urlOf(app), body: stay({ roomType, ...oneNight }) })).body.totalPrice;

    assert.deepEqual(
      [await price('Single Bed'), await price('Double Bed'), await price('Twin Bed'), await price('Four Bed Suite')],
      [3000, 5000, 7000, 12000]
    );
    app.close();
  });

  it('accepts 60 nights and refuses 61', async () => {
    assert.equal((await book({ checkIn: '2027-04-01', checkOut: '2027-05-31' })).status, 201);
    assert.equal((await book({ checkIn: '2027-04-01', checkOut: '2027-06-01' })).status, 400);
  });

  it('can start yesterday for guests in another time zone, but not earlier', async () => {
    assert.equal((await book({ checkIn: '2027-03-09', checkOut: '2027-03-11' })).status, 201);
    assert.equal((await book({ checkIn: '2027-03-08', checkOut: '2027-03-11' })).status, 400);
  });

  const invalid = {
    'no name': { name: '   ' },
    'a name that is not text': { name: { first: 'Zoë' } },
    'a name with 121 characters': { name: 'x'.repeat(121) },
    'an incomplete email address': { email: 'zoe@example' },
    'letters in the phone number': { phone: 'call me maybe' },
    'an unknown room type': { roomType: 'Penthouse' },
    'an unknown amenity': { amenities: [5] },
    'amenities that are not a list': { amenities: 'Spa' },
    '30 February': { checkIn: '2028-02-30', checkOut: '2028-03-02' },
    'another date format': { checkIn: '20/03/2027' },
    'check-out on the day of check-in': { checkOut: '2027-03-20' },
    'check-out before check-in': { checkOut: '2027-03-19' },
  };
  for (const [what, changes] of Object.entries(invalid)) {
    it(`is refused with ${what}`, async () => {
      assert.equal((await book(changes)).status, 400);
      assert.equal((await bookings()).length, 0);
    });
  }

  it('is refused when the body is not JSON or missing', async () => {
    const post = (options) => fetch(`${base}/api/bookings`, { method: 'POST', ...options });
    const broken = await post({ headers: { 'Content-Type': 'application/json' }, body: '{"name":' });

    assert.equal(broken.status, 400);
    assert.equal((await post({})).status, 400);
  });
});

describe('free rooms', () => {
  it('30 guests at once get exactly the 10 suites', async () => {
    const answers = await fillSuites(30);

    assert.equal(answers.filter((a) => a.status === 201).length, 10);
    assert.equal(answers.filter((a) => a.status === 409).length, 20);
    assert.equal((await bookings()).length, 10);
  });

  it('guests who book different room types at once do not block each other', async () => {
    const types = ['Single Bed', 'Double Bed', 'Twin Bed', 'Four Bed Suite'];
    const answers = await Promise.all(Array.from({ length: 32 }, (_, i) => book({ roomType: types[i % 4] })));

    assert.deepEqual([...new Set(answers.map((a) => a.status))], [201]);
  });

  it('a guest can arrive on the day another one leaves', async () => {
    await fillSuites(10);

    const next = await book({ roomType: 'Four Bed Suite', checkIn: '2027-03-23', checkOut: '2027-03-24' });
    const before = await book({ roomType: 'Four Bed Suite', checkIn: '2027-03-19', checkOut: '2027-03-20' });
    const lastNight = await book({ roomType: 'Four Bed Suite', checkIn: '2027-03-22', checkOut: '2027-03-24' });

    assert.deepEqual([next.status, before.status, lastNight.status], [201, 201, 409]);
  });

  it('short stays after each other use one room, not several', async () => {
    await fillSuites(5, { checkIn: '2027-03-20', checkOut: '2027-03-21' });
    await fillSuites(5, { checkIn: '2027-03-22', checkOut: '2027-03-23' });

    assert.equal((await book({ roomType: 'Four Bed Suite' })).status, 201);
  });

  it('are shown for the dates a guest asks for', async () => {
    await fillSuites(3, { checkIn: '2027-03-20', checkOut: '2027-03-21' });
    await fillSuites(2, { checkIn: '2027-03-21', checkOut: '2027-03-22' });

    const res = await call('GET', '/api/availability?checkIn=2027-03-20&checkOut=2027-03-22');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.free, { 'Single Bed': 50, 'Double Bed': 20, 'Twin Bed': 20, 'Four Bed Suite': 7 });
    assert.equal((await call('GET', '/api/availability?checkIn=2027-03-20')).status, 400);
    assert.equal((await call('GET', '/api/availability?checkIn=2027-03-20&checkOut=2027-03-20')).status, 400);
  });
});

describe('the booking of a guest', () => {
  const look = (body, to) => call('POST', '/api/your-booking', { body, to });
  const cancel = (body, to) => call('POST', '/api/your-booking/cancel', { body, to });

  it('is shown for its number and email, without name and phone', async () => {
    const { id } = (await book({ amenities: [1, 3] })).body;
    const res = await look({ id: ` ${id} `, email: ' ZOE@example.com ' });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      id,
      roomType: 'Double Bed',
      checkIn: '2027-03-20',
      checkOut: '2027-03-23',
      nights: 3,
      amenities: [1, 3],
      totalPrice: 17400,
      canCancel: true,
    });
  });

  it('gets the same answer for a wrong number, a wrong email and nonsense', async () => {
    const { id } = (await book()).body;
    const wrong = [
      { id: id + 1, email: 'zoe@example.com' },
      { id, email: 'someone@example.com' },
      { id },
      { email: 'zoe@example.com' },
      { id: [id], email: { a: 1 } },
      { id: `${id} OR 1=1`, email: 'zoe@example.com' },
    ];
    const answers = [];
    for (const body of wrong) answers.push(await look(body));
    for (const body of wrong.slice(0, 2)) answers.push(await cancel(body));

    assert.deepEqual([...new Set(answers.map((a) => `${a.status} ${JSON.stringify(a.body)}`))], [
      '404 {"message":"No booking has this number and this email."}',
    ]);
    assert.equal((await bookings()).length, 1);
  });

  it('can be cancelled once, and the room is free again', async () => {
    const [{ body: first }] = await fillSuites(10);
    assert.equal((await book({ roomType: 'Four Bed Suite' })).status, 409);

    const own = { id: first.id, email: 'zoe@example.com' };
    assert.equal((await cancel(own)).status, 200);
    assert.equal((await cancel(own)).status, 404);
    assert.equal((await look(own)).status, 404);
    assert.equal((await book({ roomType: 'Four Bed Suite' })).status, 201);
  });

  it('can be cancelled on the day of arrival, but not later', async () => {
    const today = (await book({ checkIn: '2027-03-10', checkOut: '2027-03-12' })).body;
    const begun = (await book({ checkIn: '2027-03-09', checkOut: '2027-03-12' })).body;

    assert.deepEqual([today.canCancel, begun.canCancel], [true, false]);
    assert.equal((await cancel({ id: today.id, email: 'zoe@example.com' })).status, 200);
    assert.equal((await cancel({ id: begun.id, email: 'zoe@example.com' })).status, 409);
  });

  it('is locked after 10 failed tries, also for the right email', async () => {
    const own = { id: (await book()).body.id, email: 'zoe@example.com' };
    for (let i = 0; i < 12; i++) assert.equal((await look(own)).status, 200);
    for (let i = 0; i < 10; i++) await (i % 2 ? cancel : look)({ ...own, email: `guess${i}@example.com` });

    assert.equal((await look(own)).status, 429);
    assert.equal((await cancel(own)).status, 429);
  });
});

describe('login', () => {
  const login = (body, to) => call('POST', '/api/admin-login', { body, to });

  it('gives the manager a token that opens the admin routes for an hour', async () => {
    const res = await login({ email: ENV.ADMIN_EMAIL, password: ENV.ADMIN_PASSWORD });

    assert.equal(res.status, 200);
    const { user, iat, exp } = jwt.verify(res.body.token, ENV.JWT_SECRET);
    assert.equal(user.role, 'admin');
    assert.equal(exp - iat, 3600);
    assert.equal((await call('GET', '/api/admin/stats', { token: res.body.token })).status, 200);
  });

  it('is refused with a wrong or missing password', async () => {
    assert.equal((await login({ email: ENV.ADMIN_EMAIL, password: 'nope' })).status, 401);
    assert.equal((await login({ email: ENV.ADMIN_EMAIL })).status, 401);
    assert.equal((await login({})).status, 401);
  });

  it('is locked after 10 wrong passwords, also for the right one', async () => {
    for (let i = 0; i < 10; i++) await login({ email: ENV.ADMIN_EMAIL, password: `guess ${i}` });

    assert.equal((await login({ email: ENV.ADMIN_EMAIL, password: ENV.ADMIN_PASSWORD })).status, 429);
  });
});

describe('admin routes', () => {
  const routes = [
    ['GET', '/api/admin/bookings'],
    ['PUT', '/api/admin/bookings/1'],
    ['DELETE', '/api/admin/bookings/1'],
    ['GET', '/api/admin/stats'],
    ['GET', '/api/admin/feedback'],
    ['GET', '/api/admin/amenities/stats'],
    ['GET', '/api/admin/amenities/bookings?amenity=Spa'],
  ];
  const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(
    JSON.stringify({ user: { role: 'admin' }, exp: 4102444800 })
  ).toString('base64url')}.`;
  const refused = {
    'without a token': [undefined, 401],
    'with a made-up token': ['not.a.jwt', 403],
    'with an unsigned token': [unsigned, 403],
    'with a token signed by somebody else': [sign({ role: 'admin' }, 'another-secret-with-more-than-32-characters'), 403],
    'with an expired token': [sign({ role: 'admin' }, undefined, { expiresIn: -1 }), 403],
    'with the token of a guest': [sign({ role: 'guest' }), 403],
  };
  for (const [how, [token, status]] of Object.entries(refused)) {
    it(`answer ${status} ${how}`, async () => {
      const answers = await Promise.all(
        routes.map(([method, path]) => call(method, path, { token, body: method === 'PUT' ? { customer_name: 'x' } : undefined }))
      );
      assert.deepEqual(answers.map((a) => a.status), routes.map(() => status));
    });
  }
});

describe('managing bookings', () => {
  it('finds them by name, room type, amenity and date', async () => {
    await book({ name: 'Asha 100%', roomType: 'Twin Bed', amenities: [2] });
    await book({ name: 'Bilal', email: 'bilal@example.com', checkIn: '2027-04-01', checkOut: '2027-04-02', amenities: [1, 3] });

    const names = async (query) => (await bookings(query)).map((b) => b.customer_name);
    assert.deepEqual(await names(''), ['Bilal', 'Asha 100%']);
    assert.deepEqual(await names('?name=ASHA'), ['Asha 100%']);
    assert.deepEqual(await names('?name=%25'), ['Asha 100%']);
    assert.deepEqual(await names('?name=_'), []);
    assert.deepEqual(await names('?email=bilal'), ['Bilal']);
    assert.deepEqual(await names('?roomType=Twin%20Bed'), ['Asha 100%']);
    assert.deepEqual(await names('?amenity=Breakfast'), ['Bilal']);
    assert.deepEqual(await names('?checkIn=2027-04-01'), ['Bilal']);
    assert.deepEqual(await names('?bookingDate=2027-03-10&amenity=Gym'), ['Asha 100%']);
  });

  it('treats SQL in a search as text', async () => {
    await book();

    assert.deepEqual(await bookings(`?name=${encodeURIComponent("' OR 1=1 -- ")}`), []);
  });

  it('refuses a search for a date that does not exist', async () => {
    assert.equal((await call('GET', '/api/admin/bookings?checkIn=2027-02-30', { token: admin })).status, 400);
  });

  it('changes only the fields that are sent', async () => {
    const { id } = (await book({ amenities: [2] })).body;

    assert.equal((await edit(id, { customer_name: 'Zoë F. Rao', id: 999, booking_date: '2000-01-01' })).status, 200);
    const [saved] = await bookings();
    assert.deepEqual(
      [saved.id, saved.customer_name, saved.customer_email, saved.total_price, saved.booking_date],
      [id, 'Zoë F. Rao', 'zoe@example.com', 15800, '2027-03-10 12:00:00']
    );
  });

  it('gives a changed stay a new price, unless the manager sets one', async () => {
    const { id } = (await book({ amenities: [3] })).body;

    await edit(id, { check_out_date: '2027-03-25', room_type: 'Twin Bed' });
    assert.equal((await bookings())[0].total_price, 35900);
    await edit(id, { check_out_date: '2027-03-24', total_price: 20000.5 });
    assert.equal((await bookings())[0].total_price, 20000.5);
  });

  it('refuses invalid changes and leaves the booking as it was', async () => {
    const { id } = (await book()).body;
    const wrong = [
      {},
      { unknown: 1 },
      { customer_name: '' },
      { customer_email: 'no' },
      { room_type: 'Castle' },
      { check_out_date: '2027-03-20' },
      { check_in_date: '2027-03-23' },
      { total_price: '' },
      { total_price: -1 },
      { total_price: 100000000 },
      { amenities: [9] },
    ];

    for (const change of wrong) assert.equal((await edit(id, change)).status, 400, JSON.stringify(change));
    const [saved] = await bookings();
    assert.deepEqual([saved.check_in_date, saved.check_out_date, saved.total_price], ['2027-03-20', '2027-03-23', 15000]);
  });

  it('does not move a booking to a room type or dates that are sold out', async () => {
    const suites = await fillSuites(10);
    const { id } = (await book()).body;

    assert.equal((await edit(id, { room_type: 'Four Bed Suite' })).status, 409);
    assert.equal((await bookings('?roomType=Double%20Bed')).length, 1);
    // A booking doesn't stand in its own way.
    assert.equal((await edit(suites[0].body.id, { check_out_date: '2027-03-22' })).status, 200);
  });

  it('gives a room free again after a booking is deleted', async () => {
    const suites = await fillSuites(10);
    const remove = () => call('DELETE', `/api/admin/bookings/${suites[0].body.id}`, { token: admin });

    assert.equal((await remove()).status, 200);
    assert.equal((await remove()).status, 404);
    assert.equal((await book({ roomType: 'Four Bed Suite' })).status, 201);
  });

  it('answers 404 or 400 for a booking that does not exist', async () => {
    assert.equal((await edit(999999, { customer_name: 'x' })).status, 404);
    assert.equal((await edit('abc', { customer_name: 'x' })).status, 400);
  });
});

describe('dashboard numbers', () => {
  it('count the rooms that are taken tonight, not future bookings', async () => {
    await book({ checkIn: '2027-03-10', checkOut: '2027-03-11' });
    await book({ checkIn: '2027-03-09', checkOut: '2027-03-10' });
    await book({ checkIn: '2027-03-11', checkOut: '2027-03-12' });

    const { availability } = (await call('GET', '/api/admin/stats', { token: admin })).body;
    assert.deepEqual(availability, {
      roomsAvailable: 99,
      staffAvailable: 198,
      byType: { 'Single Bed': 50, 'Double Bed': 19, 'Twin Bed': 20, 'Four Bed Suite': 10 },
    });
  });

  it('add up the sales of the last 7 days', async () => {
    const guest = { name: 'Old', email: 'old@example.com', phone: '9876543210', roomType: 'Single Bed', checkIn: '2027-03-01', checkOut: '2027-03-02', amenities: [], total: 3000 };
    await store.insertBooking({ ...guest, bookedAt: '2027-03-03 23:59:59' });
    await store.insertBooking({ ...guest, bookedAt: '2027-03-04 00:00:00' });
    await book({ amenities: [1, 2] });

    const { weekly, days, months } = (await call('GET', '/api/admin/stats', { token: admin })).body;
    assert.deepEqual(weekly, { totalSales: 20300, amenitiesSales: 2300, roomSales: 18000 });
    assert.deepEqual([days.length, days[0].date, days[0].total, days[6].total], [7, '2027-03-04', 3000, 17300]);
    assert.deepEqual([months.length, months[0].month, months[5].month, months[5].total], [6, '2026-10', '2027-03', 23300]);
  });

  it('list who arrives and leaves today, and the coming 14 nights', async () => {
    const arriving = (await book({ checkIn: '2027-03-10', checkOut: '2027-03-12' })).body.id;
    const leaving = (await book({ checkIn: '2027-03-09', checkOut: '2027-03-10' })).body.id;

    const { body } = await call('GET', '/api/admin/stats', { token: admin });
    assert.deepEqual(body.arriving, [{ id: arriving, customer_name: 'Zoë Fernandes', room_type: 'Double Bed' }]);
    assert.deepEqual(body.leaving.map((b) => b.id), [leaving]);
    assert.deepEqual(body.nights.map((n) => n.taken), [1, 1, ...Array(12).fill(0)]);
    assert.deepEqual(body.nights.map((n) => n.arriving), [1, ...Array(13).fill(0)]);
    assert.deepEqual(body.nights.map((n) => n.leaving), [1, 0, 1, ...Array(11).fill(0)]);
    assert.equal(body.nights[13].date, '2027-03-23');
    assert.equal(body.sampleBookings, 0);
  });

  it('count extras, nights and stars over all bookings and ratings', async () => {
    await book({ roomType: 'Double Bed', checkIn: '2027-03-20', checkOut: '2027-03-23', amenities: [1, 3] });
    const gone = (await book({ roomType: 'Twin Bed', checkIn: '2027-04-01', checkOut: '2027-04-05', amenities: [3] })).body.id;
    const stars = { name: 'A', email: 'a@example.com' };
    await call('POST', '/api/feedback', { body: { ...stars, amenitiesRating: 5, hospitalityRating: 4 } });
    await call('POST', '/api/feedback', { body: { ...stars, amenitiesRating: 5, hospitalityRating: 1 } });

    const shares = async () => (await call('GET', '/api/admin/stats', { token: admin })).body.shares;
    assert.deepEqual(await shares(), {
      bookings: 2,
      extras: { Spa: 1, Gym: 0, Breakfast: 2, 'Airport Transfer': 0 },
      nights: { 'Single Bed': 0, 'Double Bed': 3, 'Twin Bed': 4, 'Four Bed Suite': 0 },
      ratings: { 1: 1, 2: 0, 3: 0, 4: 1, 5: 2 },
    });
    await call('DELETE', `/api/admin/bookings/${gone}`, { token: admin });
    const { bookings, extras, nights } = await shares();
    assert.deepEqual([bookings, extras.Breakfast, nights['Twin Bed']], [1, 1, 0]);
  });

  it('show what each amenity earned and who booked it', async () => {
    const { id } = (await book({ amenities: [1, 4] })).body;
    await book({ amenities: [1] });

    const stats = (await call('GET', '/api/admin/amenities/stats', { token: admin })).body;
    assert.deepEqual(stats, { total: 5000, breakdown: { Spa: 3000, Gym: 0, Breakfast: 0, 'Airport Transfer': 2000 } });
    const rows = (await call('GET', '/api/admin/amenities/bookings?amenity=Airport%20Transfer', { token: admin })).body;
    assert.deepEqual(rows, [
      { id, customer_name: 'Zoë Fernandes', booking_date: '2027-03-10', check_in_date: '2027-03-20', check_out_date: '2027-03-23', amenity_cost: 2000 },
    ]);
  });
});

describe('calendar', () => {
  it('shows the free rooms of every single night', async () => {
    await fillSuites(10, { checkIn: '2027-03-20', checkOut: '2027-03-21' });
    await book({ checkIn: '2027-03-21', checkOut: '2027-03-22' });

    const { nights } = (await call('GET', '/api/calendar?from=2027-03-19&to=2027-03-23')).body;
    assert.deepEqual(nights.map((n) => n.date), ['2027-03-19', '2027-03-20', '2027-03-21', '2027-03-22']);
    assert.deepEqual(nights.map((n) => n.free['Four Bed Suite']), [10, 0, 10, 10]);
    assert.deepEqual(nights.map((n) => n.free['Double Bed']), [20, 20, 19, 20]);
  });

  it('refuses a span that is empty, turned around or too long', async () => {
    for (const span of ['from=2027-03-19&to=2027-03-19', 'from=2027-03-19&to=2027-03-18', 'from=2027-01-01&to=2028-01-01', 'from=2027-03-19']) {
      assert.equal((await call('GET', `/api/calendar?${span}`)).status, 400, span);
    }
  });
});

describe('room plan', () => {
  const sampleStays = () => createSampleData(NOW).bookings.map((b, i) => ({ id: i + 1, ...b }));

  it('has a number for every room and knows who sleeps there tonight', async () => {
    const { id } = (await book({ checkIn: '2027-03-10', checkOut: '2027-03-12' })).body;
    const later = (await book({ checkIn: '2027-03-12', checkOut: '2027-03-13' })).body.id;

    assert.equal((await call('GET', '/api/admin/rooms')).status, 401);
    const { date, rooms } = (await call('GET', '/api/admin/rooms', { token: admin })).body;
    assert.equal(date, '2027-03-10');
    assert.equal(new Set(rooms.map((r) => r.number)).size, 100);
    const taken = rooms.filter((r) => r.guest);
    assert.deepEqual(taken.map((r) => [r.guest.id, r.type, r.guest.total_price]), [[id, 'Double Bed', 10000]]);
    assert.deepEqual(rooms.filter((r) => r.next).map((r) => r.next.id), [later]);
  });

  it('finds a room for every stay, and no room has two guests on one night', () => {
    const stays = sampleStays();
    const numbers = assignRooms(stays);
    assert.equal(numbers.size, stays.length);
    for (const { number, type } of ROOMS) {
      const own = stays.filter((s) => numbers.get(s.id) === number).sort((a, b) => a.check_in_date.localeCompare(b.check_in_date));
      assert.ok(own.every((s) => s.room_type === type));
      assert.ok(own.every((s, i) => i === 0 || own[i - 1].check_out_date <= s.check_in_date), `two guests in ${number}`);
    }
  });

  it('keeps the room of a guest when somebody books who arrives later', () => {
    const stays = sampleStays();
    const before = assignRooms(stays);
    const late = { id: 99999, room_type: 'Single Bed', check_in_date: '2027-03-11', check_out_date: '2027-03-12' };
    const after = assignRooms([...stays, late]);
    for (const s of stays.filter((b) => b.check_in_date <= '2027-03-10')) assert.equal(after.get(s.id), before.get(s.id));
  });
});

describe('sample data', () => {
  const nights = Object.entries(ROOM_CAPACITY);

  it('is the same on every reset and ends today, at any time of the year', () => {
    for (const now of [NOW, new Date(2027, 0, 1, 0, 0), new Date(2028, 1, 29, 23, 59), new Date(2027, 7, 31, 8, 0)]) {
      const { bookings: rows, feedback } = createSampleData(now);
      assert.deepEqual(createSampleData(now).bookings, rows);
      const times = rows.map((b) => b.booking_date);
      assert.ok(times.at(-1).startsWith(createSampleData(now).bookings.at(-1).booking_date.slice(0, 10)));
      assert.ok(new Date(times.at(-1)) <= now, `${times.at(-1)} lies after ${now}`);
      assert.equal(new Set(times.map((t) => t.slice(0, 7))).size, 6, 'a month without bookings');
      assert.ok(feedback.length > 20 && feedback.every((f) => new Date(f.submitted_at) <= now));
      for (const [type, rooms] of nights) {
        assert.ok(busiestNight(rows.filter((b) => b.room_type === type)) <= rooms, `${type} is overbooked`);
      }
    }
  });

  it('leaves room for bookings that are already there', () => {
    const own = Array.from({ length: 10 }, () => ({ room_type: 'Four Bed Suite', check_in_date: '2027-03-10', check_out_date: '2027-03-30' }));
    const { bookings: rows } = createSampleData(NOW, own);
    const clash = rows.filter((b) => b.room_type === 'Four Bed Suite' && b.check_in_date < '2027-03-30' && b.check_out_date > '2027-03-10');
    assert.deepEqual(clash, []);
  });

  it('can be put back without touching other bookings', { skip: !useMysql && 'needs MySQL' }, async () => {
    assert.equal(await store.isEmpty(), true);
    const own = (await book()).body.id;
    assert.equal(await store.isEmpty(), false);

    const { bookings: rows } = await store.replaceSampleData((stays) => createSampleData(NOW, stays));
    const [first] = (await bookings()).filter((b) => b.id !== own);
    await edit(first.id, { customer_name: 'Changed' });
    await store.replaceSampleData((stays) => createSampleData(NOW, stays));

    const all = await bookings();
    assert.equal(all.length, rows.length + 1);
    assert.ok(all.some((b) => b.id === own) && !all.some((b) => b.customer_name === 'Changed'));
    assert.equal(await store.countSampleBookings(), rows.length);
  });
});

describe('feedback', () => {
  const send = (changes) =>
    call('POST', '/api/feedback', {
      body: { name: 'Zoë', email: 'zoe@example.com', amenitiesRating: 5, hospitalityRating: 4, comments: 'Quiet room', ...changes },
    });

  it('reaches the manager', async () => {
    assert.equal((await send()).status, 201);

    const [row] = (await call('GET', '/api/admin/feedback', { token: admin })).body;
    assert.deepEqual(
      [row.name, row.amenities_rating, row.hospitality_rating, row.comments, row.submitted_at],
      ['Zoë', 5, 4, 'Quiet room', '2027-03-10 12:00:00']
    );
  });

  it('needs both ratings, from 1 to 5', async () => {
    assert.equal((await send({ amenitiesRating: 0 })).status, 400);
    assert.equal((await send({ hospitalityRating: 6 })).status, 400);
    assert.equal((await send({ hospitalityRating: undefined })).status, 400);
  });
});

describe('server', () => {
  it('answers browsers from the allowed address only', async () => {
    const origin = async (Origin) =>
      (await call('GET', '/api/health', { headers: { Origin } })).headers.get('access-control-allow-origin');

    assert.equal(await origin('https://allowed.example'), 'https://allowed.example');
    assert.equal(await origin('https://other.example'), null);
  });

  it('does not tell the outside what went wrong inside', async () => {
    const broken = { ...store, staysBetween: async () => { throw new Error('ER_ACCESS_DENIED hotel_user@db'); }, ping: async () => { throw new Error('ECONNREFUSED'); } };
    const app = await listen(createApp({ store: broken, config, logger: { error() {} } }));

    const res = await call('GET', '/api/availability?checkIn=2027-03-20&checkOut=2027-03-21', { to: urlOf(app) });
    assert.deepEqual([res.status, res.body], [500, { message: 'The server could not finish this request.' }]);
    assert.equal((await call('GET', '/api/health', { to: urlOf(app) })).status, 503);
    app.close();
  });

  it('does not start without its secrets, or with the example values in production', () => {
    assert.throws(() => loadConfig({}), /JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD/);
    assert.throws(() => loadConfig({ ...ENV, NODE_ENV: 'production', ADMIN_PASSWORD: 'replace_with_a_strong_password' }), /ADMIN_PASSWORD/);
    assert.throws(() => loadConfig({ ...ENV, NODE_ENV: 'production', JWT_SECRET: 'short' }), /32/);
    assert.throws(() => loadConfig({ ...ENV, NODE_ENV: 'production', ADMIN_PASSWORD: DEMO_ADMIN.password }), /demo password is public/);
  });

  it('is open to this computer only, except in production', () => {
    assert.equal(loadConfig(ENV).host, '127.0.0.1');
    assert.equal(loadConfig({ ...ENV, NODE_ENV: 'production' }).host, '0.0.0.0');
  });

  it('encrypts the way to a database on another computer', () => {
    assert.equal(loadConfig(ENV).db.ssl, undefined);
    assert.deepEqual(loadConfig({ ...ENV, DB_HOST: 'db.example.com' }).db.ssl, {});
    assert.equal(loadConfig({ ...ENV, DB_HOST: 'db.example.com' }).db.allowPublicKeyRetrieval, undefined);
    assert.equal(loadConfig({ ...ENV, DB_HOST: 'db', DB_TLS: 'off' }).db.ssl, undefined);
  });
});
