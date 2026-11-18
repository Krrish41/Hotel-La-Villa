// DEMO MODE backend: an in-browser implementation of the Hotel La Villa REST API.
// Used only when REACT_APP_API_URL is not set (e.g. the GitHub Pages build).
// Data lives in localStorage of the visitor's browser; nothing is sent to any server.
// It mirrors backend/app.js (same endpoints, validation, price rules, analytics).

// Demo-only credentials, shown on the login page in demo mode. Unrelated to any real backend.
export const DEMO_ADMIN = { email: 'demo.manager@example.com', password: 'demo-admin-123' };

const STORAGE_KEY = 'hotel-la-villa-demo-db-v1';
const DEMO_SECRET_SIGNATURE = 'demo-signature';

const ROOM_RATES = { 'Single Bed': 3000, 'Double Bed': 5000, 'Twin Bed': 7000, 'Four Bed Suite': 12000 };
const ROOM_CAPACITY = { 'Single Bed': 50, 'Twin Bed': 20, 'Double Bed': 20, 'Four Bed Suite': 10 };
const AMENITY_PRICES = { 1: 1500, 2: 800, 3: 900, 4: 2000 };
const AMENITY_NAMES = { 1: 'Spa', 2: 'Gym', 3: 'Breakfast', 4: 'Airport Transfer' };
const AMENITY_ID_BY_NAME = { Spa: 1, Gym: 2, Breakfast: 3, 'Airport Transfer': 4 };
const ROOM_ALIASES = { 'twin bed delux': 'Twin Bed', 'twin bed deluxe': 'Twin Bed' };
const MAX_NIGHTS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- helpers ----------
const pad = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDateTime = (d) => `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const dayOffset = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return fmtDate(d);
};
const nightsBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

function normalizeRoomType(v) {
  if (typeof v !== 'string') return null;
  const key = v.trim().toLowerCase();
  if (ROOM_ALIASES[key]) return ROOM_ALIASES[key];
  return Object.keys(ROOM_RATES).find((k) => k.toLowerCase() === key) || null;
}

function parseDateOnly(v) {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function normalizeAmenities(v) {
  if (v == null) return [];
  if (!Array.isArray(v)) return null;
  const ids = [];
  for (const raw of v) {
    const id = Number(raw);
    if (!Number.isInteger(id) || !AMENITY_PRICES[id]) return null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.sort((a, b) => a - b);
}

function buildQuote({ roomType, checkIn, checkOut, amenities }) {
  const room = normalizeRoomType(roomType);
  if (!room) return { ok: false, message: `Unknown room type. Choose one of: ${Object.keys(ROOM_RATES).join(', ')}.` };
  const inDate = parseDateOnly(checkIn);
  const outDate = parseDateOnly(checkOut);
  if (!inDate || !outDate) return { ok: false, message: 'Dates must be in YYYY-MM-DD format.' };
  const nights = nightsBetween(inDate, outDate);
  if (nights < 1) return { ok: false, message: 'Check-out must be after check-in.' };
  if (nights > MAX_NIGHTS) return { ok: false, message: `Maximum stay is ${MAX_NIGHTS} nights.` };
  const ids = normalizeAmenities(amenities);
  if (!ids) return { ok: false, message: 'Invalid amenities. Use an array of ids 1-4.' };
  const total = ROOM_RATES[room] * nights + ids.reduce((s, id) => s + AMENITY_PRICES[id], 0);
  return { ok: true, quote: { roomType: room, checkIn: inDate, checkOut: outDate, nights, amenities: ids, total } };
}

const b64url = (obj) => btoa(JSON.stringify(obj)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

// ---------- seed data ----------
function seed() {
  // [name, email, phone, room, checkInOffset, checkOutOffset, amenities, bookedDaysAgo, hour]
  const rows = [
    ['Aarav Mehta', 'aarav.mehta@example.com', '9876500001', 'Double Bed', 1, 4, [1, 3], 0, 9],
    ['Diya Kapoor', 'diya.kapoor@example.com', '9876500002', 'Single Bed', 0, 2, [3], 0, 14],
    ['Rohan Iyer', 'rohan.iyer@example.com', '9876500003', 'Four Bed Suite', 3, 6, [1, 2, 4], 1, 11],
    ['Sara Khan', 'sara.khan@example.com', '9876500004', 'Twin Bed', 2, 5, [2, 3], 1, 16],
    ['Vikram Rao', 'vikram.rao@example.com', '9876500005', 'Double Bed', -1, 1, [4], 2, 10],
    ['Neha Verma', 'neha.verma@example.com', '9876500006', 'Single Bed', 5, 7, [], 2, 18],
    ['Kabir Singh', 'kabir.singh@example.com', '9876500007', 'Twin Bed', 7, 9, [1], 3, 12],
    ['Meera Nair', 'meera.nair@example.com', '9876500008', 'Four Bed Suite', 10, 12, [1, 3], 4, 13],
    ['Arjun Das', 'arjun.das@example.com', '9876500009', 'Double Bed', 4, 8, [2], 5, 15],
    ['Ishita Bose', 'ishita.bose@example.com', '9876500010', 'Single Bed', 0, 1, [3, 4], 6, 8],
    ['Karan Malhotra', 'karan.malhotra@example.com', '9876500011', 'Twin Bed', -9, -6, [1], 12, 10],
    ['Pooja Reddy', 'pooja.reddy@example.com', '9876500012', 'Double Bed', -20, -17, [], 25, 17],
  ];
  const bookings = rows.map((r, i) => {
    const q = buildQuote({ roomType: r[3], checkIn: dayOffset(r[4]), checkOut: dayOffset(r[5]), amenities: r[6] }).quote;
    const booked = new Date();
    booked.setDate(booked.getDate() - r[7]);
    booked.setHours(r[8], 15, 0, 0);
    return {
      id: i + 1,
      customer_name: r[0],
      customer_email: r[1],
      customer_phone: r[2],
      room_type: q.roomType,
      check_in_date: q.checkIn,
      check_out_date: q.checkOut,
      total_price: q.total,
      amenities: q.amenities,
      booking_date: fmtDateTime(booked),
    };
  });
  const fb = [
    ['Aarav Mehta', 'aarav.mehta@example.com', 5, 5, 'Spotless room and a wonderful spa.'],
    ['Sara Khan', 'sara.khan@example.com', 4, 5, 'Friendly staff, breakfast could have more variety.'],
    ['Vikram Rao', 'vikram.rao@example.com', 4, 4, ''],
    ['Pooja Reddy', 'pooja.reddy@example.com', 3, 4, 'Airport pickup was a little late.'],
  ].map((f, i) => ({
    id: i + 1,
    name: f[0],
    email: f[1],
    amenities_rating: f[2],
    hospitality_rating: f[3],
    comments: f[4] || null,
    submitted_at: fmtDateTime(new Date(Date.now() - (i + 1) * 3600 * 1000 * 5)),
  }));
  return { version: 1, nextBookingId: bookings.length + 1, nextFeedbackId: fb.length + 1, bookings, feedback: fb };
}

// ---------- persistence (localStorage with in-memory fallback) ----------
let memoryDb = null;

function loadDb() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const db = JSON.parse(raw);
      if (db && db.version === 1) return db;
    }
  } catch (_) { /* fall through */ }
  if (memoryDb) return memoryDb;
  const db = seed();
  saveDb(db);
  return db;
}

function saveDb(db) {
  memoryDb = db;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (_) { /* storage unavailable: keep in memory for this session */ }
}

export function resetDemoData() {
  memoryDb = null;
  try { window.localStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
  saveDb(seed());
}

// ---------- request handling ----------
const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function authenticate(headers) {
  const auth = headers.get('authorization') || '';
  const [scheme, token] = auth.split(' ');
  if (!token || (scheme || '').toLowerCase() !== 'bearer') {
    return { error: reply(401, { message: 'Access denied. No token provided.' }) };
  }
  try {
    const [h, p, s] = token.split('.');
    const payload = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')));
    if (!h || s !== DEMO_SECRET_SIGNATURE || payload.exp * 1000 <= Date.now()) throw new Error('bad token');
    if (!payload.user || payload.user.role !== 'admin') return { error: reply(403, { message: 'Admin role required.' }) };
    return { user: payload.user };
  } catch (_) {
    return { error: reply(403, { message: 'Invalid token.' }) };
  }
}

function parseAmenities(v) {
  return Array.isArray(v) ? v.map(Number).filter(Number.isInteger) : [];
}

function sortByBookingDateDesc(rows) {
  return [...rows].sort((a, b) =>
    a.booking_date < b.booking_date ? 1 : a.booking_date > b.booking_date ? -1 : b.id - a.id);
}

export async function demoFetch(path, options = {}) {
  const url = new URL(path, 'http://demo.local');
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  let body = {};
  if (options.body) {
    try { body = JSON.parse(options.body); } catch (_) { return reply(400, { message: 'Invalid JSON body' }); }
  }
  const route = url.pathname;
  const q = url.searchParams;

  if (method === 'GET' && route === '/api/health') return reply(200, { status: 'ok', store: 'demo-localstorage' });

  // ----- public -----
  if (method === 'POST' && route === '/api/admin-login') {
    if (body.email === DEMO_ADMIN.email && body.password === DEMO_ADMIN.password) {
      const token = `${b64url({ alg: 'none', typ: 'DEMO' })}.${b64url({
        user: { email: DEMO_ADMIN.email, role: 'admin' },
        exp: Math.floor(Date.now() / 1000) + 3600,
      })}.${DEMO_SECRET_SIGNATURE}`;
      return reply(200, { success: true, token });
    }
    return reply(401, { success: false, message: 'Invalid Credentials' });
  }

  if (method === 'POST' && route === '/api/bookings') {
    const { name, email, phone, roomType, checkIn, checkOut, amenities } = body;
    if (!name || !email || !phone || !roomType || !checkIn || !checkOut) {
      return reply(400, { message: 'All fields are required.' });
    }
    if (!EMAIL_RE.test(String(email))) return reply(400, { message: 'Invalid email address.' });
    const result = buildQuote({ roomType, checkIn, checkOut, amenities });
    if (!result.ok) return reply(400, { message: result.message });
    const quote = result.quote;
    if (nightsBetween(dayOffset(-1), quote.checkIn) < 0) return reply(400, { message: 'Check-in date is in the past.' });
    const db = loadDb();
    const taken = db.bookings.filter(
      (b) => normalizeRoomType(b.room_type) === quote.roomType && b.check_in_date < quote.checkOut && b.check_out_date > quote.checkIn
    ).length;
    if (taken >= ROOM_CAPACITY[quote.roomType]) {
      return reply(409, { message: `No ${quote.roomType} rooms available for those dates.` });
    }
    const id = db.nextBookingId++;
    db.bookings.push({
      id,
      customer_name: String(name).trim(),
      customer_email: String(email).trim(),
      customer_phone: String(phone).trim(),
      room_type: quote.roomType,
      check_in_date: quote.checkIn,
      check_out_date: quote.checkOut,
      total_price: quote.total,
      amenities: quote.amenities,
      booking_date: fmtDateTime(new Date()),
    });
    saveDb(db);
    return reply(201, { message: 'Booking successful!', id, roomType: quote.roomType, nights: quote.nights, totalPrice: quote.total });
  }

  if (method === 'POST' && route === '/api/feedback') {
    const { name, email, amenitiesRating, hospitalityRating, comments } = body;
    if (!name || !email || amenitiesRating == null || hospitalityRating == null) {
      return reply(400, { message: 'Missing required fields' });
    }
    if (!EMAIL_RE.test(String(email))) return reply(400, { message: 'Invalid email address.' });
    const ar = Number(amenitiesRating);
    const hr = Number(hospitalityRating);
    if (![ar, hr].every((n) => Number.isInteger(n) && n >= 0 && n <= 5)) {
      return reply(400, { message: 'Ratings must be whole numbers from 0 to 5.' });
    }
    const db = loadDb();
    db.feedback.push({
      id: db.nextFeedbackId++,
      name: String(name).trim(),
      email: String(email).trim(),
      amenities_rating: ar,
      hospitality_rating: hr,
      comments: comments ? String(comments).slice(0, 2000) : null,
      submitted_at: fmtDateTime(new Date()),
    });
    saveDb(db);
    return reply(201, { message: 'Feedback submitted' });
  }

  // ----- admin (JWT-style token, role must be admin) -----
  if (!route.startsWith('/api/admin/')) return reply(404, { message: 'Not found' });
  const auth = authenticate(headers);
  if (auth.error) return auth.error;
  const db = loadDb();

  if (method === 'GET' && route === '/api/admin/bookings') {
    const has = (hay, needle) => String(hay).toLowerCase().includes(String(needle).toLowerCase());
    const roomType = q.get('roomType') ? normalizeRoomType(q.get('roomType')) || q.get('roomType') : null;
    const amenity = q.get('amenities') ? AMENITY_ID_BY_NAME[q.get('amenities')] || Number(q.get('amenities')) : null;
    const rows = db.bookings.filter((r) => {
      if (q.get('name') && !has(r.customer_name, q.get('name'))) return false;
      if (q.get('email') && !has(r.customer_email, q.get('email'))) return false;
      if (q.get('phone') && !has(r.customer_phone, q.get('phone'))) return false;
      if (roomType && normalizeRoomType(r.room_type) !== roomType) return false;
      if (q.get('checkIn') && r.check_in_date !== q.get('checkIn')) return false;
      if (q.get('checkOut') && r.check_out_date !== q.get('checkOut')) return false;
      if (q.get('bookingDate') && r.booking_date.slice(0, 10) !== q.get('bookingDate')) return false;
      if (amenity && !r.amenities.includes(amenity)) return false;
      return true;
    });
    return reply(200, sortByBookingDateDesc(rows));
  }

  const idMatch = /^\/api\/admin\/bookings\/([^/]+)$/.exec(route);
  if (idMatch && (method === 'PUT' || method === 'DELETE')) {
    const id = Number(idMatch[1]);
    if (!Number.isInteger(id) || id < 1) return reply(400, { message: 'Invalid booking id' });
    const row = db.bookings.find((b) => b.id === id);
    if (method === 'DELETE') {
      if (!row) return reply(404, { message: 'Booking not found' });
      db.bookings = db.bookings.filter((b) => b.id !== id);
      saveDb(db);
      return reply(200, { message: 'Booking deleted' });
    }
    const fields = {};
    for (const k of ['customer_name', 'customer_email', 'customer_phone']) if (body[k] !== undefined) fields[k] = String(body[k]);
    if (body.customer_email !== undefined && !EMAIL_RE.test(fields.customer_email)) return reply(400, { message: 'Invalid email address.' });
    if (body.room_type !== undefined) {
      const rt = normalizeRoomType(body.room_type);
      if (!rt) return reply(400, { message: 'Unknown room type.' });
      fields.room_type = rt;
    }
    for (const k of ['check_in_date', 'check_out_date']) {
      if (body[k] !== undefined) {
        const d = parseDateOnly(String(body[k]));
        if (!d) return reply(400, { message: 'Dates must be YYYY-MM-DD.' });
        fields[k] = d;
      }
    }
    if (fields.check_in_date && fields.check_out_date && fields.check_out_date <= fields.check_in_date) {
      return reply(400, { message: 'Check-out must be after check-in.' });
    }
    if (body.total_price !== undefined) {
      const p = Number(body.total_price);
      if (!Number.isFinite(p) || p < 0) return reply(400, { message: 'Invalid total price.' });
      fields.total_price = p;
    }
    if (body.amenities !== undefined) {
      const ids = normalizeAmenities(body.amenities);
      if (!ids) return reply(400, { message: 'Invalid amenities.' });
      fields.amenities = ids;
    }
    if (Object.keys(fields).length === 0) return reply(400, { message: 'No valid fields to update' });
    if (!row) return reply(404, { message: 'Booking not found' });
    Object.assign(row, fields);
    saveDb(db);
    return reply(200, { message: 'Booking updated' });
  }

  if (method === 'GET' && route === '/api/admin/stats') {
    const cutoff = Date.now() - 7 * 86400000;
    const weekly = db.bookings.filter((b) => new Date(b.booking_date.replace(' ', 'T')).getTime() >= cutoff);
    let totalSales = 0;
    let amenitiesSales = 0;
    for (const b of weekly) {
      totalSales += Number(b.total_price) || 0;
      for (const id of parseAmenities(b.amenities)) amenitiesSales += AMENITY_PRICES[id] || 0;
    }
    const today = dayOffset(0);
    const active = db.bookings.filter((b) => b.check_out_date >= today);
    const activeByType = {};
    for (const b of active) {
      const key = normalizeRoomType(b.room_type) || b.room_type;
      activeByType[key] = (activeByType[key] || 0) + 1;
    }
    const totalRooms = Object.values(ROOM_CAPACITY).reduce((a, b) => a + b, 0);
    const byType = {};
    for (const [type, cap] of Object.entries(ROOM_CAPACITY)) byType[type] = Math.max(cap - (activeByType[type] || 0), 0);
    return reply(200, {
      weekly: { totalSales, amenitiesSales, roomSales: Math.max(totalSales - amenitiesSales, 0) },
      availability: {
        roomsAvailable: Math.max(totalRooms - active.length, 0),
        staffAvailable: Math.max(200 - active.length * 2, 0),
        byType,
      },
    });
  }

  if (method === 'GET' && route === '/api/admin/amenities/stats') {
    const totals = { Spa: 0, Gym: 0, Breakfast: 0, 'Airport Transfer': 0 };
    for (const b of db.bookings) for (const id of parseAmenities(b.amenities)) totals[AMENITY_NAMES[id]] += AMENITY_PRICES[id];
    return reply(200, { total: Object.values(totals).reduce((a, b) => a + b, 0), breakdown: totals });
  }

  if (method === 'GET' && route === '/api/admin/amenities/bookings') {
    const id = AMENITY_ID_BY_NAME[q.get('amenity')];
    if (!id) return reply(200, []);
    return reply(
      200,
      sortByBookingDateDesc(db.bookings)
        .filter((b) => parseAmenities(b.amenities).includes(id))
        .map((b) => ({
          customer_name: b.customer_name || 'N/A',
          booking_date: b.booking_date.split(' ')[0],
          check_in_date: b.check_in_date,
          check_out_date: b.check_out_date,
          amenity_cost: AMENITY_PRICES[id],
        }))
    );
  }

  if (method === 'GET' && route === '/api/admin/feedback') {
    return reply(200, [...db.feedback].sort((a, b) => b.id - a.id));
  }

  return reply(404, { message: 'Not found' });
}
