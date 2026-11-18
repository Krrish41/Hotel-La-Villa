// backend/store.memory.js
// In-memory implementation of the same store interface as store.mysql.js.
// Used by the automated tests so they run without MySQL (CI, laptops without Docker).
import { roomTypeVariants } from './pricing.js';

const pad = (n) => String(n).padStart(2, '0');
const fmtDateTime = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const today = () => fmtDateTime(new Date()).slice(0, 10);

export function createMemoryStore() {
  let bookings = [];
  let feedback = [];
  let nextBookingId = 1;
  let nextFeedbackId = 1;

  return {
    kind: 'memory',
    async ping() {},

    async insertBooking(b) {
      const row = {
        id: nextBookingId++,
        customer_name: b.name,
        customer_email: b.email,
        customer_phone: b.phone,
        room_type: b.roomType,
        check_in_date: b.checkIn,
        check_out_date: b.checkOut,
        total_price: Number(b.totalPrice),
        amenities: [...b.amenities],
        booking_date: fmtDateTime(new Date()),
      };
      bookings.push(row);
      return row.id;
    },

    async countOverlapping(roomType, checkIn, checkOut) {
      const variants = roomTypeVariants(roomType);
      return bookings.filter(
        (r) => variants.includes(r.room_type) && r.check_in_date < checkOut && r.check_out_date > checkIn
      ).length;
    },

    async searchBookings(f) {
      let rows = bookings.filter((r) => {
        const has = (hay, needle) => String(hay).toLowerCase().includes(String(needle).toLowerCase());
        if (f.name && !has(r.customer_name, f.name)) return false;
        if (f.email && !has(r.customer_email, f.email)) return false;
        if (f.phone && !has(r.customer_phone, f.phone)) return false;
        if (f.roomTypes && f.roomTypes.length && !f.roomTypes.includes(r.room_type)) return false;
        if (f.checkIn && r.check_in_date !== f.checkIn) return false;
        if (f.checkOut && r.check_out_date !== f.checkOut) return false;
        if (f.bookingDate && r.booking_date.slice(0, 10) !== f.bookingDate) return false;
        if (f.amenityId && !r.amenities.includes(Number(f.amenityId))) return false;
        return true;
      });
      rows = rows.sort((a, b) => (a.booking_date < b.booking_date ? 1 : a.booking_date > b.booking_date ? -1 : b.id - a.id));
      return rows.map((r) => ({ ...r, amenities: [...r.amenities] }));
    },

    async updateBooking(id, fields) {
      const row = bookings.find((r) => r.id === Number(id));
      if (!row) return 0;
      for (const [k, v] of Object.entries(fields)) {
        if (v === undefined) continue;
        row[k] = k === 'amenities' ? [...v] : k === 'total_price' ? Number(v) : v;
      }
      return 1;
    },

    async deleteBooking(id) {
      const before = bookings.length;
      bookings = bookings.filter((r) => r.id !== Number(id));
      return before - bookings.length;
    },

    async weeklyBookings() {
      const cutoff = Date.now() - 7 * 86400000;
      return bookings
        .filter((r) => new Date(r.booking_date.replace(' ', 'T')).getTime() >= cutoff)
        .map((r) => ({ id: r.id, total_price: r.total_price, amenities: [...r.amenities], room_type: r.room_type }));
    },

    async activeCountsByType() {
      const t = today();
      const counts = {};
      for (const r of bookings) if (r.check_out_date >= t) counts[r.room_type] = (counts[r.room_type] || 0) + 1;
      return Object.entries(counts).map(([room_type, cnt]) => ({ room_type, cnt }));
    },

    async amenityColumn() {
      return bookings.map((r) => ({ amenities: [...r.amenities] }));
    },

    async bookingsForAmenityReport() {
      return [...bookings]
        .sort((a, b) => (a.booking_date < b.booking_date ? 1 : a.booking_date > b.booking_date ? -1 : b.id - a.id))
        .map((r) => ({ ...r, amenities: [...r.amenities] }));
    },

    async insertFeedback(f) {
      feedback.push({
        id: nextFeedbackId++,
        name: f.name,
        email: f.email,
        amenities_rating: f.amenitiesRating,
        hospitality_rating: f.hospitalityRating,
        comments: f.comments || null,
        submitted_at: fmtDateTime(new Date()),
      });
    },

    async listFeedback() {
      return [...feedback].sort((a, b) => b.id - a.id);
    },

    async close() {},
  };
}
