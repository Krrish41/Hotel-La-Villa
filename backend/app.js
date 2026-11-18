// backend/app.js
// Express app factory. Data access is injected (MySQL store in production, in-memory store in tests).
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import {
  AMENITY_NAMES,
  AMENITY_PRICES_INR,
  ROOM_CAPACITY,
  buildQuote,
  nightsBetween,
  normalizeAmenities,
  normalizeRoomType,
  parseDateOnly,
  roomTypeVariants,
} from './pricing.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AMENITY_ID_BY_NAME = { Spa: 1, Gym: 2, Breakfast: 3, 'Airport Transfer': 4 };

// Accepts a JSON array, a JSON string, or null; always returns an array of numbers.
export function parseAmenities(value) {
  let arr = value;
  if (typeof value === 'string') {
    try { arr = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(arr)) return [];
  return arr.map(Number).filter((n) => Number.isInteger(n));
}

const digest = (s) => crypto.createHash('sha256').update(String(s ?? '')).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
const dateOnly = (v) => (v ? String(v).split(' ')[0].split('T')[0] : 'N/A');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function createApp({ store, config, logger = console }) {
  const app = express();
  app.disable('x-powered-by');

  // --- Middleware ---
  if (config.corsOrigin !== false) {
    app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin }));
  }
  app.use(express.json({ limit: '100kb' }));
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    next();
  });

  // Unexpected errors: log details, only expose the message outside production.
  const fail = (res, status, message, error) => {
    if (error) logger.error(message, error);
    const body = { message };
    if (error && !config.isProd) body.error = error.message;
    return res.status(status).json(body);
  };

  // --- Auth ---
  const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'] || '';
    const [scheme, token] = authHeader.split(' ');
    if (!token || scheme.toLowerCase() !== 'bearer') {
      return res.status(401).json({ message: 'Access denied. No token provided.' });
    }
    try {
      const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      req.user = decoded.user;
      next();
    } catch {
      res.status(403).json({ message: 'Invalid token.' });
    }
  };
  const requireAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin role required.' });
    }
    next();
  };
  const adminOnly = [verifyToken, requireAdmin];

  // --- Health ---
  app.get('/api/health', async (req, res) => {
    try {
      await store.ping();
      res.json({ status: 'ok', store: store.kind });
    } catch (e) {
      fail(res, 503, 'Database unavailable', e);
    }
  });

  // --- Public: booking ---
  app.post('/api/bookings', async (req, res) => {
    // NOTE: totalPrice from the client is intentionally ignored; the price is computed here.
    const { name, email, phone, roomType, checkIn, checkOut, amenities } = req.body || {};

    if (!name || !email || !phone || !roomType || !checkIn || !checkOut) {
      return res.status(400).json({ message: 'All fields are required.' });
    }
    if (!EMAIL_RE.test(String(email))) return res.status(400).json({ message: 'Invalid email address.' });
    if (String(name).length > 120 || String(phone).length > 32 || String(email).length > 255) {
      return res.status(400).json({ message: 'Name, email or phone is too long.' });
    }

    const result = buildQuote({ roomType, checkIn, checkOut, amenities });
    if (!result.ok) return res.status(400).json({ message: result.message });
    const q = result.quote;
    if (q.checkIn < todayStr() && nightsBetween(q.checkIn, todayStr()) > 1) {
      return res.status(400).json({ message: 'Check-in date is in the past.' });
    }

    try {
      const taken = await store.countOverlapping(q.roomType, q.checkIn, q.checkOut);
      if (taken >= ROOM_CAPACITY[q.roomType]) {
        return res.status(409).json({ message: `No ${q.roomType} rooms available for those dates.` });
      }
      const id = await store.insertBooking({
        name: String(name).trim(),
        email: String(email).trim(),
        phone: String(phone).trim(),
        roomType: q.roomType,
        checkIn: q.checkIn,
        checkOut: q.checkOut,
        totalPrice: q.total,
        amenities: q.amenities,
      });
      res.status(201).json({
        message: 'Booking successful!',
        id,
        roomType: q.roomType,
        nights: q.nights,
        totalPrice: q.total,
      });
    } catch (e) {
      fail(res, 500, 'Failed to create booking.', e);
    }
  });

  // --- Public: feedback ---
  app.post('/api/feedback', async (req, res) => {
    const { name, email, amenitiesRating, hospitalityRating, comments } = req.body || {};
    if (!name || !email || amenitiesRating == null || hospitalityRating == null) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (!EMAIL_RE.test(String(email))) return res.status(400).json({ message: 'Invalid email address.' });
    const ar = Number(amenitiesRating);
    const hr = Number(hospitalityRating);
    if (![ar, hr].every((n) => Number.isInteger(n) && n >= 0 && n <= 5)) {
      return res.status(400).json({ message: 'Ratings must be whole numbers from 0 to 5.' });
    }
    try {
      await store.insertFeedback({
        name: String(name).trim(),
        email: String(email).trim(),
        amenitiesRating: ar,
        hospitalityRating: hr,
        comments: comments ? String(comments).slice(0, 2000) : null,
      });
      res.status(201).json({ message: 'Feedback submitted' });
    } catch (e) {
      fail(res, 500, 'Failed to submit feedback', e);
    }
  });

  // --- Public: admin login ---
  app.post('/api/admin-login', (req, res) => {
    const { email, password } = req.body || {};
    const emailOk = safeEqual(email, config.adminEmail);
    const passOk = safeEqual(password, config.adminPassword);
    if (!(emailOk && passOk)) return res.status(401).json({ success: false, message: 'Invalid Credentials' });
    const token = jwt.sign({ user: { email: config.adminEmail, role: 'admin' } }, config.jwtSecret, {
      expiresIn: '1h',
      algorithm: 'HS256',
    });
    res.json({ success: true, token });
  });

  // --- Admin: bookings CRUD ---
  app.get('/api/admin/bookings', adminOnly, async (req, res) => {
    const { name, email, phone, roomType, checkIn, checkOut, amenities, bookingDate } = req.query;
    const filters = { name, email, phone, checkIn, checkOut, bookingDate };
    if (roomType) {
      const canonical = normalizeRoomType(String(roomType));
      filters.roomTypes = canonical ? roomTypeVariants(canonical) : [String(roomType)];
    }
    if (amenities) {
      const id = AMENITY_ID_BY_NAME[amenities] || Number(amenities);
      filters.amenityId = Number.isInteger(id) ? id : -1;
    }
    try {
      res.json(await store.searchBookings(filters));
    } catch (e) {
      fail(res, 500, 'Failed to fetch bookings.', e);
    }
  });

  app.put('/api/admin/bookings/:id', adminOnly, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Invalid booking id' });
    const b = req.body || {};
    const fields = {};
    for (const k of ['customer_name', 'customer_email', 'customer_phone']) {
      if (b[k] !== undefined) fields[k] = String(b[k]);
    }
    if (b.customer_email !== undefined && !EMAIL_RE.test(fields.customer_email)) {
      return res.status(400).json({ message: 'Invalid email address.' });
    }
    if (b.room_type !== undefined) {
      const rt = normalizeRoomType(b.room_type);
      if (!rt) return res.status(400).json({ message: 'Unknown room type.' });
      fields.room_type = rt;
    }
    for (const [k, label] of [['check_in_date', 'Check-in'], ['check_out_date', 'Check-out']]) {
      if (b[k] !== undefined) {
        const d = parseDateOnly(String(b[k]));
        if (!d) return res.status(400).json({ message: `${label} date must be YYYY-MM-DD.` });
        fields[k] = d;
      }
    }
    if (fields.check_in_date && fields.check_out_date && fields.check_out_date <= fields.check_in_date) {
      return res.status(400).json({ message: 'Check-out must be after check-in.' });
    }
    if (b.total_price !== undefined) {
      const p = Number(b.total_price);
      if (!Number.isFinite(p) || p < 0) return res.status(400).json({ message: 'Invalid total price.' });
      fields.total_price = p; // admin may override the computed price
    }
    if (b.amenities !== undefined) {
      const ids = normalizeAmenities(b.amenities);
      if (!ids) return res.status(400).json({ message: 'Invalid amenities.' });
      fields.amenities = ids;
    }
    if (Object.keys(fields).length === 0) return res.status(400).json({ message: 'No valid fields to update' });

    try {
      const affected = await store.updateBooking(id, fields);
      if (!affected) return res.status(404).json({ message: 'Booking not found' });
      res.json({ message: 'Booking updated' });
    } catch (e) {
      fail(res, 500, 'Failed to update booking', e);
    }
  });

  app.delete('/api/admin/bookings/:id', adminOnly, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Invalid booking id' });
    try {
      const affected = await store.deleteBooking(id);
      if (!affected) return res.status(404).json({ message: 'Booking not found' });
      res.json({ message: 'Booking deleted' });
    } catch (e) {
      fail(res, 500, 'Failed to delete booking', e);
    }
  });

  // --- Admin: dashboard stats ---
  app.get('/api/admin/stats', adminOnly, async (req, res) => {
    try {
      const [weeklyRows, activeRows] = await Promise.all([store.weeklyBookings(), store.activeCountsByType()]);

      // Normalise legacy spellings (e.g. 'Twin Bed Delux') onto the canonical room keys.
      const activeByType = {};
      let roomsBooked = 0;
      for (const r of activeRows) {
        const key = normalizeRoomType(r.room_type) || r.room_type;
        activeByType[key] = (activeByType[key] || 0) + Number(r.cnt);
        roomsBooked += Number(r.cnt);
      }

      let totalWeeklySales = 0;
      let weeklyAmenitiesSales = 0;
      for (const row of weeklyRows) {
        totalWeeklySales += Number(row.total_price) || 0;
        for (const id of parseAmenities(row.amenities)) weeklyAmenitiesSales += AMENITY_PRICES_INR[id] || 0;
      }
      const weeklyRoomSales = Math.max(totalWeeklySales - weeklyAmenitiesSales, 0);

      // 100 rooms in total, 200 staff, 2 staff allocated per active booking.
      const totalRooms = Object.values(ROOM_CAPACITY).reduce((a, b) => a + b, 0);
      const totalStaff = 200;
      const roomsAvailable = Math.max(totalRooms - roomsBooked, 0);
      const staffAvailable = Math.max(totalStaff - roomsBooked * 2, 0);
      const byType = {};
      for (const [type, capacity] of Object.entries(ROOM_CAPACITY)) {
        byType[type] = Math.max(capacity - (activeByType[type] || 0), 0);
      }

      res.json({
        weekly: { totalSales: totalWeeklySales, amenitiesSales: weeklyAmenitiesSales, roomSales: weeklyRoomSales },
        availability: { roomsAvailable, staffAvailable, byType },
      });
    } catch (e) {
      fail(res, 500, 'Failed to compute stats', e);
    }
  });

  // --- Admin: amenities ---
  app.get('/api/admin/amenities/stats', adminOnly, async (req, res) => {
    try {
      const rows = await store.amenityColumn();
      const totals = { Spa: 0, Gym: 0, Breakfast: 0, 'Airport Transfer': 0 };
      for (const r of rows) {
        for (const id of parseAmenities(r.amenities)) {
          if (AMENITY_NAMES[id]) totals[AMENITY_NAMES[id]] += AMENITY_PRICES_INR[id];
        }
      }
      const total = Object.values(totals).reduce((a, b) => a + b, 0);
      res.json({ total, breakdown: totals });
    } catch (e) {
      fail(res, 500, 'Failed to compute amenities stats', e);
    }
  });

  app.get('/api/admin/amenities/bookings', adminOnly, async (req, res) => {
    const amenityId = AMENITY_ID_BY_NAME[req.query.amenity];
    if (!amenityId) return res.json([]);
    try {
      const rows = await store.bookingsForAmenityReport();
      res.json(
        rows
          .filter((r) => parseAmenities(r.amenities).includes(amenityId))
          .map((r) => ({
            customer_name: r.customer_name || 'N/A',
            booking_date: dateOnly(r.booking_date),
            check_in_date: dateOnly(r.check_in_date),
            check_out_date: dateOnly(r.check_out_date),
            amenity_cost: AMENITY_PRICES_INR[amenityId],
          }))
      );
    } catch (e) {
      fail(res, 500, 'Failed to fetch amenity bookings', e);
    }
  });

  // --- Admin: feedback ---
  app.get('/api/admin/feedback', adminOnly, async (req, res) => {
    try {
      res.json(await store.listFeedback());
    } catch (e) {
      fail(res, 500, 'Failed to fetch feedback', e);
    }
  });

  // --- Fallbacks ---
  app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body' });
    if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request body too large' });
    fail(res, 500, 'Internal server error', err);
  });

  return app;
}
