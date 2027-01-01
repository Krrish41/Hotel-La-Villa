// What each endpoint checks and answers. app.js serves these routes with Express,
// src/demoServer.js serves the same ones inside the browser.
import { addDays, formatDate, formatDateTime, nightsBetween, parseDate } from './dates.js';
import {
  AMENITIES,
  ROOM_CAPACITY,
  ROOMS,
  amenityPrice,
  assignRooms,
  buildQuote,
  freeRooms,
  isDifferentStay,
  normalizeAmenities,
  normalizeRoomType,
} from './pricing.js';

const STAFF = 200;
const STAFF_PER_ROOM = 2;
const DAYS_SHOWN = 7;
const NIGHTS_SHOWN = 14;
const CALENDAR_NIGHTS = 100; // the most nights one request for the calendar can ask for
const MONTHS_SHOWN = 6;
const MAX_PRICE = 99999999.99; // DECIMAL(10,2) in schema.sql

export class RequestError extends Error {
  constructor(status, message, options) {
    super(message, options);
    this.status = status;
  }
}

const refuse = (message, status = 400) => {
  throw new RequestError(status, message);
};

function readText(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim()) refuse(`${label} is missing.`);
  const text = value.trim();
  if (text.length > maxLength) refuse(`${label} can have at most ${maxLength} characters.`);
  return text;
}

const readName = (value) => readText(value, 'Name', 120);

function readEmail(value) {
  const email = readText(value, 'Email', 255);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) refuse('The email address is not complete.');
  return email;
}

function readPhone(value) {
  const phone = readText(value, 'Phone number', 32);
  if (!/^\+?[\d\s-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7) {
    refuse('The phone number needs at least 7 digits.');
  }
  return phone;
}

const readDate = (value, label) => parseDate(value) ?? refuse(`${label} must be a date like 2027-03-31.`);

const readRoomType = (value) => normalizeRoomType(value) ?? refuse('Unknown room type.');

const readAmenities = (value) => normalizeAmenities(value) ?? refuse('Unknown amenity. Send a list of ids from 1 to 4.');

function readPrice(value) {
  if (typeof value !== 'number' || !(value >= 0 && value <= MAX_PRICE)) refuse('The total price must be a number from 0.');
  return value;
}

function readRating(value) {
  if (!Number.isInteger(value) || value < 1 || value > 5) refuse('Give both ratings, from 1 to 5.');
  return value;
}

function readId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) refuse('Invalid booking id.');
  return id;
}

const EDITABLE = {
  customer_name: readName,
  customer_email: readEmail,
  customer_phone: readPhone,
  room_type: readRoomType,
  check_in_date: (value) => readDate(value, 'Check-in'),
  check_out_date: (value) => readDate(value, 'Check-out'),
  amenities: readAmenities,
  total_price: readPrice,
};

const FILTERS = {
  name: String,
  email: String,
  phone: String,
  roomType: readRoomType,
  checkIn: (value) => readDate(value, 'Check-in'),
  checkOut: (value) => readDate(value, 'Check-out'),
  bookingDate: (value) => readDate(value, 'Booking date'),
  amenity: (value) => AMENITIES.find((a) => a.name === value)?.id ?? refuse('Unknown amenity.'),
};

const readGiven = (readers, input) =>
  Object.fromEntries(
    Object.entries(readers)
      .filter(([key]) => input[key] !== undefined && input[key] !== '')
      .map(([key, read]) => [key, read(input[key])])
  );

const soldOut = () => refuse('No room of this type is free on every night of this stay.', 409);

const amenityIncome = (bookings) =>
  bookings.reduce((sum, b) => sum + b.amenities.reduce((s, id) => s + amenityPrice(id), 0), 0);

function income(bookings) {
  const total = bookings.reduce((sum, b) => sum + b.total_price, 0);
  const amenities = Math.min(amenityIncome(bookings), total);
  return { total, rooms: total - amenities, amenities };
}

// Only the date of arrival decides whether a guest can still cancel.
const guestView = (b, today) => ({
  id: b.id,
  roomType: b.room_type,
  checkIn: b.check_in_date,
  checkOut: b.check_out_date,
  nights: nightsBetween(b.check_in_date, b.check_out_date),
  amenities: b.amenities,
  totalPrice: b.total_price,
  canCancel: b.check_in_date >= today,
});

const guestAndRoom = ({ id, customer_name, room_type }) => ({ id, customer_name, room_type });

// `clock` returns the current time as a Date. Tests pass a fixed one.
export function createRoutes({ store, clock = () => new Date() }) {
  const today = () => formatDate(clock());

  async function health() {
    try {
      await store.ping();
    } catch (cause) {
      throw new RequestError(503, 'The database does not answer.', { cause });
    }
    return { status: 200, body: { status: 'ok', store: store.kind } };
  }

  async function availability({ query }) {
    const checkIn = readDate(query.checkIn, 'Check-in');
    const checkOut = readDate(query.checkOut, 'Check-out');
    if (nightsBetween(checkIn, checkOut) < 1) refuse('Check-out must be after check-in.');
    const stays = await store.staysBetween(checkIn, checkOut);
    const free = Object.keys(ROOM_CAPACITY).map((type) => [
      type,
      freeRooms(type, stays.filter((s) => s.room_type === type), checkIn, checkOut),
    ]);
    return { status: 200, body: { checkIn, checkOut, free: Object.fromEntries(free) } };
  }

  // Free rooms of every type for each single night, for the calendar.
  async function calendar({ query }) {
    const from = readDate(query.from, 'From');
    const to = readDate(query.to, 'To');
    const length = nightsBetween(from, to);
    if (length < 1 || length > CALENDAR_NIGHTS) refuse(`Ask for 1 to ${CALENDAR_NIGHTS} nights.`);
    const stays = await store.staysBetween(from, to);
    const nights = Array.from({ length }, (_, i) => {
      const date = formatDate(addDays(new Date(`${from}T12:00:00`), i));
      const taken = stays.filter((s) => s.check_in_date <= date && s.check_out_date > date);
      const free = Object.entries(ROOM_CAPACITY).map(([type, rooms]) => [
        type,
        Math.max(rooms - taken.filter((s) => s.room_type === type).length, 0),
      ]);
      return { date, free: Object.fromEntries(free) };
    });
    return { status: 200, body: { nights } };
  }

  async function createBooking({ body }) {
    const guest = { name: readName(body.name), email: readEmail(body.email), phone: readPhone(body.phone) };
    const { quote, problem } = buildQuote(body);
    if (problem) refuse(problem);
    // One day of tolerance, because it can still be yesterday where the guest is.
    if (quote.checkIn < formatDate(addDays(clock(), -1))) refuse('The check-in date is in the past.');

    const id = await store.insertBooking({ ...guest, ...quote, bookedAt: formatDateTime(clock()) });
    if (id === null) soldOut();
    const saved = {
      id,
      room_type: quote.roomType,
      check_in_date: quote.checkIn,
      check_out_date: quote.checkOut,
      amenities: quote.amenities,
      total_price: quote.total,
    };
    return { status: 201, body: guestView(saved, today()) };
  }

  // A guest needs the number and the email of the booking. Whatever is wrong, the answer is the same one, so that
  // nobody finds out which numbers exist.
  async function findOwnBooking({ id, email }) {
    const number = /^\s*\d{1,12}\s*$/.test(id) ? Number(id) : 0;
    const booking = await store.findBooking(number);
    const isOwn = booking && typeof email === 'string' && booking.customer_email.toLowerCase() === email.trim().toLowerCase();
    return isOwn ? booking : refuse('No booking has this number and this email.', 404);
  }

  async function yourBooking({ body }) {
    return { status: 200, body: guestView(await findOwnBooking(body), today()) };
  }

  async function cancelBooking({ body }) {
    const booking = await findOwnBooking(body);
    if (!guestView(booking, today()).canCancel) refuse('This stay has already begun. Ask the reception.', 409);
    await store.deleteBooking(booking.id);
    return { status: 200, body: { message: 'Booking cancelled.' } };
  }

  async function createFeedback({ body }) {
    await store.insertFeedback({
      name: readName(body.name),
      email: readEmail(body.email),
      amenitiesRating: readRating(body.amenitiesRating),
      hospitalityRating: readRating(body.hospitalityRating),
      comments: body.comments ? readText(body.comments, 'The comment', 2000) : null,
      submittedAt: formatDateTime(clock()),
    });
    return { status: 201, body: { message: 'Feedback saved.' } };
  }

  async function listBookings({ query }) {
    return { status: 200, body: await store.searchBookings(readGiven(FILTERS, query)) };
  }

  // Only the fields that are sent change. A new stay or new amenities also get a new price,
  // unless the manager sends one.
  async function updateBooking({ params, body }) {
    const id = readId(params.id);
    const fields = Object.fromEntries(
      Object.entries(EDITABLE).filter(([key]) => body[key] !== undefined).map(([key, read]) => [key, read(body[key])])
    );
    if (Object.keys(fields).length === 0) refuse('Nothing to change.');

    const revise = (row) => {
      if (!isDifferentStay(row, fields) && !fields.amenities) return fields;
      const next = { ...row, ...fields };
      const { quote, problem } = buildQuote({
        roomType: next.room_type,
        checkIn: next.check_in_date,
        checkOut: next.check_out_date,
        amenities: next.amenities,
      });
      if (problem) refuse(problem);
      return { total_price: quote.total, ...fields };
    };
    const result = await store.updateBooking(id, revise);
    if (result === 'missing') refuse('Booking not found.', 404);
    if (result === 'sold out') refuse('No room of this type is free on every night of the new stay.', 409);
    return { status: 200, body: { message: 'Booking saved.' } };
  }

  async function deleteBooking({ params }) {
    if (!(await store.deleteBooking(readId(params.id)))) refuse('Booking not found.', 404);
    return { status: 200, body: { message: 'Booking deleted.' } };
  }

  async function stats() {
    const now = clock();
    const days = Array.from({ length: DAYS_SHOWN }, (_, i) => formatDate(addDays(now, i - DAYS_SHOWN + 1)));
    const nights = Array.from({ length: NIGHTS_SHOWN }, (_, i) => formatDate(addDays(now, i)));
    const months = Array.from({ length: MONTHS_SHOWN }, (_, i) =>
      formatDate(new Date(now.getFullYear(), now.getMonth() - MONTHS_SHOWN + 1 + i, 1)).slice(0, 7)
    );
    const [sales, stays, arriving, leaving, sampleBookings, all, feedback] = await Promise.all([
      store.bookingsSince(`${months[0]}-01 00:00:00`),
      // From yesterday on, so that guests who leave today are in it.
      store.staysBetween(formatDate(addDays(now, -1)), formatDate(addDays(now, NIGHTS_SHOWN))),
      store.searchBookings({ checkIn: today() }),
      store.searchBookings({ checkOut: today() }),
      store.countSampleBookings(),
      store.searchBookings({}),
      store.listFeedback(),
    ]);
    const bookedIn = (start) => sales.filter((b) => b.booking_date.startsWith(start));
    const staysOn = (night) => stays.filter((s) => s.check_in_date <= night && s.check_out_date > night);

    const nightsIn = (type) =>
      all.filter((b) => b.room_type === type).reduce((sum, b) => sum + nightsBetween(b.check_in_date, b.check_out_date), 0);
    const ratings = feedback.flatMap((f) => [f.amenities_rating, f.hospitality_rating]);

    const week = income(days.flatMap(bookedIn));
    const tonight = staysOn(today());
    const byType = Object.fromEntries(
      Object.entries(ROOM_CAPACITY).map(([type, rooms]) => [
        type,
        Math.max(rooms - tonight.filter((s) => s.room_type === type).length, 0),
      ])
    );
    return {
      status: 200,
      body: {
        today: today(),
        weekly: { totalSales: week.total, amenitiesSales: week.amenities, roomSales: week.rooms },
        days: days.map((date) => ({ date, ...income(bookedIn(date)) })),
        months: months.map((month) => ({ month, ...income(bookedIn(month)) })),
        nights: nights.map((date) => ({
          date,
          taken: staysOn(date).length,
          arriving: stays.filter((s) => s.check_in_date === date).length,
          leaving: stays.filter((s) => s.check_out_date === date).length,
        })),
        arriving: arriving.map(guestAndRoom),
        leaving: leaving.map(guestAndRoom),
        availability: {
          roomsAvailable: Object.values(byType).reduce((a, b) => a + b, 0),
          staffAvailable: Math.max(STAFF - tonight.length * STAFF_PER_ROOM, 0),
          byType,
        },
        shares: {
          bookings: all.length,
          extras: Object.fromEntries(AMENITIES.map(({ id, name }) => [name, all.filter((b) => b.amenities.includes(id)).length])),
          nights: Object.fromEntries(Object.keys(ROOM_CAPACITY).map((type) => [type, nightsIn(type)])),
          ratings: Object.fromEntries([1, 2, 3, 4, 5].map((stars) => [stars, ratings.filter((r) => r === stars).length])),
        },
        sampleBookings,
      },
    };
  }

  // Every room of the house with its guest of this night, or null, and the next booking after that.
  async function roomPlan({ query }) {
    const date = query.date ? readDate(query.date, 'Date') : today();
    const bookings = await store.searchBookings({});
    const numbers = assignRooms(bookings);
    const byRoom = Map.groupBy(bookings, (b) => numbers.get(b.id));
    const rooms = ROOMS.map((room) => {
      const stays = (byRoom.get(room.number) ?? []).sort((a, b) => a.check_in_date.localeCompare(b.check_in_date));
      return {
        ...room,
        guest: stays.find((s) => s.check_in_date <= date && s.check_out_date > date) ?? null,
        next: stays.find((s) => s.check_in_date > date) ?? null,
      };
    });
    return { status: 200, body: { date, rooms } };
  }

  async function amenityStats() {
    const bookings = await store.searchBookings({});
    const breakdown = Object.fromEntries(
      AMENITIES.map(({ id, name, price }) => [name, price * bookings.filter((b) => b.amenities.includes(id)).length])
    );
    return { status: 200, body: { total: amenityIncome(bookings), breakdown } };
  }

  async function amenityBookings({ query }) {
    const { amenity } = readGiven({ amenity: FILTERS.amenity }, query);
    if (!amenity) refuse('Name an amenity.');
    const bookings = await store.searchBookings({ amenity });
    return {
      status: 200,
      body: bookings.map((b) => ({
        id: b.id,
        customer_name: b.customer_name,
        booking_date: b.booking_date.slice(0, 10),
        check_in_date: b.check_in_date,
        check_out_date: b.check_out_date,
        amenity_cost: amenityPrice(amenity),
      })),
    };
  }

  async function listFeedback() {
    return { status: 200, body: await store.listFeedback() };
  }

  return [
    { method: 'GET', path: '/api/health', handle: health },
    { method: 'GET', path: '/api/availability', handle: availability },
    { method: 'GET', path: '/api/calendar', handle: calendar },
    { method: 'POST', path: '/api/bookings', handle: createBooking },
    { method: 'POST', path: '/api/your-booking', guessable: true, handle: yourBooking },
    { method: 'POST', path: '/api/your-booking/cancel', guessable: true, handle: cancelBooking },
    { method: 'POST', path: '/api/feedback', handle: createFeedback },
    { method: 'GET', path: '/api/admin/bookings', admin: true, handle: listBookings },
    { method: 'PUT', path: '/api/admin/bookings/:id', admin: true, handle: updateBooking },
    { method: 'DELETE', path: '/api/admin/bookings/:id', admin: true, handle: deleteBooking },
    { method: 'GET', path: '/api/admin/stats', admin: true, handle: stats },
    { method: 'GET', path: '/api/admin/rooms', admin: true, handle: roomPlan },
    { method: 'GET', path: '/api/admin/feedback', admin: true, handle: listFeedback },
    { method: 'GET', path: '/api/admin/amenities/stats', admin: true, handle: amenityStats },
    { method: 'GET', path: '/api/admin/amenities/bookings', admin: true, handle: amenityBookings },
  ];
}
