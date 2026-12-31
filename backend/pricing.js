// Room rates, room counts and price calculation. The server and the demo mode in the browser both use this file.
import { nightsBetween, parseDate } from './dates.js';

// INR per night.
export const ROOM_RATES = {
  'Single Bed': 3000,
  'Double Bed': 5000,
  'Twin Bed': 7000,
  'Four Bed Suite': 12000,
};

export const ROOM_CAPACITY = {
  'Single Bed': 50,
  'Double Bed': 20,
  'Twin Bed': 20,
  'Four Bed Suite': 10,
};

// INR per stay.
export const AMENITIES = [
  { id: 1, name: 'Spa', price: 1500 },
  { id: 2, name: 'Gym', price: 800 },
  { id: 3, name: 'Breakfast', price: 900 },
  { id: 4, name: 'Airport Transfer', price: 2000 },
];

export const MAX_NIGHTS = 60;

export const amenityPrice = (id) => AMENITIES.find((a) => a.id === id)?.price ?? 0;

export function normalizeRoomType(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return Object.keys(ROOM_RATES).find((type) => type.toLowerCase() === key) ?? null;
}

// Returns sorted ids without duplicates, or null if one of them doesn't exist.
export function normalizeAmenities(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  if (!value.every((id) => AMENITIES.some((a) => a.id === id))) return null;
  return [...new Set(value)].sort((a, b) => a - b);
}

// Returns { quote } or { problem }.
export function buildQuote({ roomType, checkIn, checkOut, amenities }) {
  const room = normalizeRoomType(roomType);
  if (!room) return { problem: `Unknown room type. Choose one of: ${Object.keys(ROOM_RATES).join(', ')}.` };
  if (!parseDate(checkIn) || !parseDate(checkOut)) return { problem: 'Dates must exist and look like 2027-03-31.' };
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1) return { problem: 'Check-out must be after check-in.' };
  if (nights > MAX_NIGHTS) return { problem: `The longest stay is ${MAX_NIGHTS} nights.` };
  const ids = normalizeAmenities(amenities);
  if (!ids) return { problem: 'Unknown amenity. Send a list of ids from 1 to 4.' };

  const total = ROOM_RATES[room] * nights + ids.reduce((sum, id) => sum + amenityPrice(id), 0);
  return { quote: { roomType: room, checkIn, checkOut, nights, amenities: ids, total } };
}

// The most rooms these stays need on any one night from checkIn up to checkOut.
// A guest who leaves on the day another one arrives doesn't count for that night.
export function busiestNight(stays, checkIn, checkOut) {
  const arrivals = stays.map((s) => s.check_in_date).filter((d) => d > checkIn && d < checkOut);
  const roomsOn = (night) => stays.filter((s) => s.check_in_date <= night && s.check_out_date > night).length;
  return Math.max(...[checkIn, ...arrivals].map(roomsOn));
}

export const freeRooms = (roomType, stays, checkIn, checkOut) =>
  Math.max(ROOM_CAPACITY[roomType] - busiestNight(stays, checkIn, checkOut), 0);

export const isDifferentStay = (row, changes) =>
  ['room_type', 'check_in_date', 'check_out_date'].some((key) => changes[key] !== undefined && changes[key] !== row[key]);
