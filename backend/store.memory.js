// Keeps bookings and feedback in memory. The API tests use it as it is, the demo mode in the browser
// passes `read` and `write` so that the data survives a reload.
import { freeRooms, isDifferentStay } from './pricing.js';

export const emptyData = () => ({ nextBookingId: 1, nextFeedbackId: 1, bookings: [], feedback: [] });

const asSample = (row, i) => ({ id: i + 1, ...row, is_sample: true });

export const withSampleRows = ({ bookings, feedback }) => ({
  nextBookingId: bookings.length + 1,
  nextFeedbackId: feedback.length + 1,
  bookings: bookings.map(asSample),
  feedback: feedback.map(asSample),
});

const newestFirst = (key) => (a, b) => b[key].localeCompare(a[key]) || b.id - a.id;
const withoutMark = ({ is_sample, ...row }) => row;
const contains = (text, part) => text.toLowerCase().includes(part.toLowerCase());

export function createMemoryStore({ kind = 'memory', read, write } = {}) {
  let memory = emptyData();
  const load = read ?? (() => memory);
  const save = write ?? ((data) => { memory = data; });

  const overlapping = (data, checkIn, checkOut) =>
    data.bookings.filter((b) => b.check_in_date < checkOut && b.check_out_date > checkIn);

  const hasFreeRoom = (data, roomType, checkIn, checkOut, exceptId) => {
    const stays = overlapping(data, checkIn, checkOut).filter((b) => b.room_type === roomType && b.id !== exceptId);
    return freeRooms(roomType, stays, checkIn, checkOut) > 0;
  };

  return {
    kind,
    async ping() {},

    // Check and insert happen without an await in between, so no other booking can slip in.
    async insertBooking(b) {
      const data = load();
      if (!hasFreeRoom(data, b.roomType, b.checkIn, b.checkOut)) return null;
      const id = data.nextBookingId++;
      data.bookings.push({
        id,
        customer_name: b.name,
        customer_email: b.email,
        customer_phone: b.phone,
        room_type: b.roomType,
        check_in_date: b.checkIn,
        check_out_date: b.checkOut,
        total_price: b.total,
        amenities: b.amenities,
        booking_date: b.bookedAt,
      });
      save(data);
      return id;
    },

    async staysBetween(checkIn, checkOut) {
      return overlapping(load(), checkIn, checkOut);
    },

    async searchBookings(f) {
      return load()
        .bookings.filter(
          (b) =>
            (!f.name || contains(b.customer_name, f.name)) &&
            (!f.email || contains(b.customer_email, f.email)) &&
            (!f.phone || contains(b.customer_phone, f.phone)) &&
            (!f.roomType || b.room_type === f.roomType) &&
            (!f.checkIn || b.check_in_date === f.checkIn) &&
            (!f.checkOut || b.check_out_date === f.checkOut) &&
            (!f.bookingDate || b.booking_date.startsWith(f.bookingDate)) &&
            (!f.amenity || b.amenities.includes(f.amenity))
        )
        .sort(newestFirst('booking_date'))
        .map(withoutMark);
    },

    async findBooking(id) {
      return load().bookings.find((b) => b.id === id) ?? null;
    },

    async updateBooking(id, revise) {
      const data = load();
      const row = data.bookings.find((b) => b.id === id);
      if (!row) return 'missing';
      const changes = revise(row);
      const next = { ...row, ...changes };
      if (isDifferentStay(row, changes) && !hasFreeRoom(data, next.room_type, next.check_in_date, next.check_out_date, id)) {
        return 'sold out';
      }
      Object.assign(row, changes);
      save(data);
      return 'saved';
    },

    async deleteBooking(id) {
      const data = load();
      const left = data.bookings.filter((b) => b.id !== id);
      const found = left.length < data.bookings.length;
      save({ ...data, bookings: left });
      return found;
    },

    async bookingsSince(time) {
      return load().bookings.filter((b) => b.booking_date >= time);
    },

    async insertFeedback(f) {
      const data = load();
      data.feedback.push({
        id: data.nextFeedbackId++,
        name: f.name,
        email: f.email,
        amenities_rating: f.amenitiesRating,
        hospitality_rating: f.hospitalityRating,
        comments: f.comments,
        submitted_at: f.submittedAt,
      });
      save(data);
    },

    async listFeedback() {
      return [...load().feedback].sort(newestFirst('submitted_at')).map(withoutMark);
    },

    async countSampleBookings() {
      return load().bookings.filter((b) => b.is_sample).length;
    },

    async close() {},
  };
}
