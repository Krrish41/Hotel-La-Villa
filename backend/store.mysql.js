import mysql from 'mysql2/promise';
import { freeRooms, isDifferentStay } from './pricing.js';

const EDITABLE = [
  'customer_name', 'customer_email', 'customer_phone', 'room_type',
  'check_in_date', 'check_out_date', 'total_price', 'amenities',
];

export function createPool(dbConfig) {
  return mysql.createPool({
    ...dbConfig,
    dateStrings: true, // DATE as 'YYYY-MM-DD', DATETIME as 'YYYY-MM-DD HH:MM:SS'
    decimalNumbers: true,
  });
}

export function createMysqlStore(pool) {
  async function transaction(work) {
    const db = await pool.getConnection();
    try {
      await db.beginTransaction();
      const result = await work(db);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  // Locks the room type until the transaction ends, so two guests can't both get the last room.
  // The lock has to come first: a snapshot taken before it would miss a booking that was just saved.
  async function hasFreeRoom(db, roomType, checkIn, checkOut, exceptId = 0) {
    await db.execute('SELECT name FROM room_types WHERE name = ? FOR UPDATE', [roomType]);
    const [stays] = await db.execute(
      `SELECT check_in_date, check_out_date FROM bookings
       WHERE room_type = ? AND check_in_date < ? AND check_out_date > ? AND id <> ?`,
      [roomType, checkOut, checkIn, exceptId]
    );
    return freeRooms(roomType, stays, checkIn, checkOut) > 0;
  }

  return {
    kind: 'mysql',

    async ping() {
      await pool.query('SELECT 1');
    },

    // Returns the id of the new booking, or null if the room type is sold out.
    async insertBooking(b) {
      return transaction(async (db) => {
        if (!(await hasFreeRoom(db, b.roomType, b.checkIn, b.checkOut))) return null;
        const [result] = await db.execute(
          `INSERT INTO bookings
           (customer_name, customer_email, customer_phone, room_type, check_in_date, check_out_date, total_price, amenities, booking_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [b.name, b.email, b.phone, b.roomType, b.checkIn, b.checkOut, b.total, JSON.stringify(b.amenities), b.bookedAt]
        );
        return result.insertId;
      });
    },

    async staysBetween(checkIn, checkOut) {
      const [rows] = await pool.execute(
        'SELECT room_type, check_in_date, check_out_date FROM bookings WHERE check_in_date < ? AND check_out_date > ?',
        [checkOut, checkIn]
      );
      return rows;
    },

    async searchBookings(f) {
      const conditions = [
        [f.name, 'LOCATE(?, customer_name) > 0'],
        [f.email, 'LOCATE(?, customer_email) > 0'],
        [f.phone, 'LOCATE(?, customer_phone) > 0'],
        [f.roomType, 'room_type = ?'],
        [f.checkIn, 'check_in_date = ?'],
        [f.checkOut, 'check_out_date = ?'],
        [f.bookingDate, 'DATE(booking_date) = ?'],
        [f.amenity && String(f.amenity), 'JSON_CONTAINS(amenities, ?)'],
      ].filter(([value]) => value);
      const where = conditions.length ? `WHERE ${conditions.map(([, sql]) => sql).join(' AND ')}` : '';
      const [rows] = await pool.execute(
        `SELECT id, customer_name, customer_email, customer_phone, room_type, check_in_date, check_out_date,
                total_price, amenities, booking_date
         FROM bookings ${where} ORDER BY booking_date DESC, id DESC`,
        conditions.map(([value]) => value)
      );
      return rows;
    },

    async findBooking(id) {
      const [[row]] = await pool.execute(
        `SELECT id, customer_email, room_type, check_in_date, check_out_date, total_price, amenities FROM bookings WHERE id = ?`,
        [id]
      );
      return row ?? null;
    },

    // `revise` gets the saved booking and returns the columns to change. Returns 'saved', 'missing' or 'sold out'.
    async updateBooking(id, revise) {
      return transaction(async (db) => {
        const [[row]] = await db.execute(
          `SELECT id, room_type, check_in_date, check_out_date, total_price, amenities
           FROM bookings WHERE id = ? FOR UPDATE`,
          [id]
        );
        if (!row) return 'missing';
        const changes = revise(row);
        const next = { ...row, ...changes };
        if (isDifferentStay(row, changes) && !(await hasFreeRoom(db, next.room_type, next.check_in_date, next.check_out_date, id))) {
          return 'sold out';
        }
        const columns = EDITABLE.filter((column) => changes[column] !== undefined);
        const values = columns.map((column) => (column === 'amenities' ? JSON.stringify(changes.amenities) : changes[column]));
        await db.execute(`UPDATE bookings SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...values, id]);
        return 'saved';
      });
    },

    async deleteBooking(id) {
      const [result] = await pool.execute('DELETE FROM bookings WHERE id = ?', [id]);
      return result.affectedRows > 0;
    },

    async bookingsSince(time) {
      const [rows] = await pool.execute('SELECT total_price, amenities, booking_date FROM bookings WHERE booking_date >= ?', [time]);
      return rows;
    },

    async insertFeedback(f) {
      await pool.execute(
        `INSERT INTO feedback (name, email, amenities_rating, hospitality_rating, comments, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [f.name, f.email, f.amenitiesRating, f.hospitalityRating, f.comments, f.submittedAt]
      );
    },

    async listFeedback() {
      const [rows] = await pool.execute(
        `SELECT id, name, email, amenities_rating, hospitality_rating, comments, submitted_at
         FROM feedback ORDER BY submitted_at DESC, id DESC`
      );
      return rows;
    },

    async isEmpty() {
      const [[{ used }]] = await pool.query('SELECT EXISTS(SELECT 1 FROM bookings) OR EXISTS(SELECT 1 FROM feedback) AS used');
      return !used;
    },

    async countSampleBookings() {
      const [[{ rows }]] = await pool.query('SELECT COUNT(*) AS `rows` FROM bookings WHERE is_sample');
      return rows;
    },

    // Deletes the old sample rows and writes what `create(ownStays)` returns. Other rows stay as they are.
    async replaceSampleData(create) {
      return transaction(async (db) => {
        await db.query('SELECT name FROM room_types FOR UPDATE');
        await db.query('DELETE FROM bookings WHERE is_sample');
        await db.query('DELETE FROM feedback WHERE is_sample');
        const [ownStays] = await db.query('SELECT room_type, check_in_date, check_out_date FROM bookings');
        const data = create(ownStays);
        await db.query(
          `INSERT INTO bookings
           (customer_name, customer_email, customer_phone, room_type, check_in_date, check_out_date, total_price, amenities, booking_date, is_sample)
           VALUES ?`,
          [data.bookings.map((b) => [
            b.customer_name, b.customer_email, b.customer_phone, b.room_type, b.check_in_date, b.check_out_date,
            b.total_price, JSON.stringify(b.amenities), b.booking_date, true,
          ])]
        );
        await db.query(
          'INSERT INTO feedback (name, email, amenities_rating, hospitality_rating, comments, submitted_at, is_sample) VALUES ?',
          [data.feedback.map((f) => [f.name, f.email, f.amenities_rating, f.hospitality_rating, f.comments, f.submitted_at, true])]
        );
        return data;
      });
    },

    async close() {
      await pool.end();
    },
  };
}
