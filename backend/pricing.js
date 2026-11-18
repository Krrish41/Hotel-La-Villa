// backend/pricing.js
// Single source of truth for room rates, capacities and price calculation.
// Prices are computed on the server; the price sent by the client is ignored.

// Nightly rate (INR) per room type.
export const ROOM_RATES = {
  'Single Bed': 3000,
  'Double Bed': 5000,
  'Twin Bed': 7000,
  'Four Bed Suite': 12000,
};

// Number of physical rooms per type.
export const ROOM_CAPACITY = {
  'Single Bed': 50,
  'Twin Bed': 20,
  'Double Bed': 20,
  'Four Bed Suite': 10,
};

// Amenity prices (INR, charged once per stay).
export const AMENITY_PRICES_INR = {
  1: 1500, // Spa Access
  2: 800, // Gym Access
  3: 900, // Breakfast
  4: 2000, // Airport Transfer
};

export const AMENITY_NAMES = {
  1: 'Spa',
  2: 'Gym',
  3: 'Breakfast',
  4: 'Airport Transfer',
};

export const MAX_NIGHTS = 60;

// Legacy / UI spellings -> canonical key. 'Twin Bed Delux' is what bookpage2 used to send.
const ROOM_ALIASES = {
  'twin bed delux': 'Twin Bed',
  'twin bed deluxe': 'Twin Bed',
};

export function normalizeRoomType(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (ROOM_ALIASES[key]) return ROOM_ALIASES[key];
  return Object.keys(ROOM_RATES).find((k) => k.toLowerCase() === key) || null;
}

// Every stored spelling that maps to a canonical room type (for SQL IN (...) lookups).
export function roomTypeVariants(canonical) {
  const variants = [canonical];
  for (const [alias, target] of Object.entries(ROOM_ALIASES)) {
    if (target === canonical) variants.push(alias.replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  return variants;
}

// Parses 'YYYY-MM-DD' (an ISO timestamp is accepted, only its date part is used).
// Returns the date as 'YYYY-MM-DD' or null when invalid.
export function parseDateOnly(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export function nightsBetween(checkIn, checkOut) {
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function normalizeAmenities(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  const ids = [];
  for (const raw of value) {
    const id = Number(raw);
    if (!Number.isInteger(id) || !AMENITY_PRICES_INR[id]) return null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.sort((x, y) => x - y);
}

// Returns { ok: true, quote } or { ok: false, message }.
export function buildQuote({ roomType, checkIn, checkOut, amenities }) {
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

  const roomCharge = ROOM_RATES[room] * nights;
  const amenityCharge = ids.reduce((sum, id) => sum + AMENITY_PRICES_INR[id], 0);
  return {
    ok: true,
    quote: {
      roomType: room,
      checkIn: inDate,
      checkOut: outDate,
      nights,
      amenities: ids,
      roomCharge,
      amenityCharge,
      total: roomCharge + amenityCharge,
    },
  };
}
