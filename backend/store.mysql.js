// backend/store.mysql.js
// MySQL-backed data access. All values are bound with ? placeholders.
import mysql from 'mysql2/promise';
import { roomTypeVariants } from './pricing.js';

export function createPool(dbConfig) {
  return mysql.createPool({
    ...dbConfig,
    dateStrings: true, // DATE/DATETIME come back as 'YYYY-MM-DD' / 'YYYY-MM-DD HH:MM:SS'
    decimalNumbers: true, // DECIMAL(10,2) -> JS number
    waitForConnections: true,
    connectionLimit: 10,
  });
}

export function createMysqlStore(pool) {
  const ALLOWED_UPDATE_COLUMNS = [
    'customer_name', 'customer_email', 'customer_phone', 'room_type',
    'check_in_date', 'check_out_date', 'total_price', 'amenities',
  ];

  return {
    kind: 'mysql',

    async ping() {
      await pool.query('SELECT 1');
    },

    async insertBooking(b) {
      const [result] = await pool.execute(
        `INSERT INTO bookings
         (customer_name, customer_email, customer_phone, room_type, check_in_date, check_out_date, total_price, amenities, booking_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [b.name, b.email, b.phone, b.roomType, b.checkIn, b.checkOut, b.totalPrice, JSON.stringify(b.amenities)]
      );
      return result.insertId;
    },

    // Number of bookings of this room type whose stay overlaps [checkIn, checkOut).
    async countOverlapping(roomType, checkIn, checkOut) {
      const variants = roomTypeVariants(roomType);
      const marks = variants.map(() => '?').join(', ');
      const [rows] = await pool.execute(
        `SELECT COUNT(*) AS cnt FROM bookings
         WHERE room_type IN (${marks}) AND check_in_date < ? AND check_out_date > ?`,
        [...variants, checkOut, checkIn]
      );
      return Number(rows[0]?.cnt || 0);
    },

    async searchBookings(f) {
      let sql = 'SELECT * FROM bookings';
      const where = [];
      const params = [];
      if (f.name) { where.push('customer_name LIKE ?'); params.push(`%${f.name}%`); }
      if (f.email) { where.push('customer_email LIKE ?'); params.push(`%${f.email}%`); }
      if (f.phone) { where.push('customer_phone LIKE ?'); params.push(`%${f.phone}%`); }
      if (f.roomTypes && f.roomTypes.length) {
        where.push(`room_type IN (${f.roomTypes.map(() => '?').join(', ')})`);
        params.push(...f.roomTypes);
      }
      if (f.checkIn) { where.push('check_in_date = ?'); params.push(f.checkIn); }
      if (f.checkOut) { where.push('check_out_date = ?'); params.push(f.checkOut); }
      if (f.bookingDate) { where.push('DATE(booking_date) = ?'); params.push(f.bookingDate); }
      if (f.amenityId) { where.push('JSON_CONTAINS(amenities, ?)'); params.push(String(f.amenityId)); }
      if (where.length) sql += ' WHERE ' + where.join(' AND ');
      sql += ' ORDER BY booking_date DESC, id DESC';
      const [rows] = await pool.execute(sql, params);
      return rows;
    },

    // fields: object keyed by column name (already validated). Returns affected rows.
    async updateBooking(id, fields) {
      const sets = [];
      const params = [];
      for (const key of ALLOWED_UPDATE_COLUMNS) {
        if (fields[key] !== undefined) {
          sets.push(`${key} = ?`);
          params.push(key === 'amenities' ? JSON.stringify(fields[key]) : fields[key]);
        }
      }
      if (!sets.length) return 0;
      params.push(id);
      const [result] = await pool.execute(`UPDATE bookings SET ${sets.join(', ')} WHERE id = ?`, params);
      return result.affectedRows;
    },

    async deleteBooking(id) {
      const [result] = await pool.execute('DELETE FROM bookings WHERE id = ?', [id]);
      return result.affectedRows;
    },

    async weeklyBookings() {
      const [rows] = await pool.execute(
        `SELECT id, total_price, amenities, room_type
         FROM bookings
         WHERE booking_date >= DATE_SUB(NOW(), INTERVAL 7 DAY)`
      );
      return rows;
    },

    // [{ room_type, cnt }] for bookings that have not checked out yet.
    async activeCountsByType() {
      const [rows] = await pool.execute(
        `SELECT room_type, COUNT(*) AS cnt
         FROM bookings
         WHERE DATE(check_out_date) >= CURDATE()
         GROUP BY room_type`
      );
      return rows.map((r) => ({ room_type: r.room_type, cnt: Number(r.cnt) }));
    },

    async amenityColumn() {
      const [rows] = await pool.execute('SELECT amenities FROM bookings WHERE amenities IS NOT NULL');
      return rows;
    },

    async bookingsForAmenityReport() {
      const [rows] = await pool.execute(
        `SELECT id, customer_name, booking_date, check_in_date, check_out_date, amenities, total_price
         FROM bookings
         ORDER BY COALESCE(booking_date, check_in_date) DESC, id DESC`
      );
      return rows;
    },

    async insertFeedback(f) {
      await pool.execute(
        `INSERT INTO feedback (name, email, amenities_rating, hospitality_rating, comments)
         VALUES (?, ?, ?, ?, ?)`,
        [f.name, f.email, f.amenitiesRating, f.hospitalityRating, f.comments || null]
      );
    },

    async listFeedback() {
      const [rows] = await pool.execute('SELECT * FROM feedback ORDER BY submitted_at DESC, id DESC');
      return rows;
    },

    async close() {
      await pool.end();
    },
  };
}
