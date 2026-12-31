-- Hotel La Villa, MySQL 8. Creates what is missing and leaves existing tables as they are.
-- Usage:  mysql -u root -p < backend/schema.sql
-- (docker-compose.yml mounts this file so it runs automatically on first start.)

CREATE DATABASE IF NOT EXISTS hotel_la_villa
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hotel_la_villa;

-- One row per room type. A booking locks its row while it looks for a free room.
CREATE TABLE IF NOT EXISTS room_types (
  name VARCHAR(50) NOT NULL,
  PRIMARY KEY (name)
) ENGINE=InnoDB;

INSERT IGNORE INTO room_types (name) VALUES
  ('Single Bed'), ('Double Bed'), ('Twin Bed'), ('Four Bed Suite');

CREATE TABLE IF NOT EXISTS bookings (
  id              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  customer_name   VARCHAR(120)  NOT NULL,
  customer_email  VARCHAR(255)  NOT NULL,
  customer_phone  VARCHAR(32)   NOT NULL,
  room_type       VARCHAR(50)   NOT NULL,           -- 'Single Bed' | 'Double Bed' | 'Twin Bed' | 'Four Bed Suite'
  check_in_date   DATE          NOT NULL,
  check_out_date  DATE          NOT NULL,
  total_price     DECIMAL(10,2) NOT NULL,           -- INR, computed by the server
  amenities       JSON          NOT NULL,           -- array of amenity ids, e.g. [1,3] (1 Spa, 2 Gym, 3 Breakfast, 4 Airport Transfer)
  booking_date    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_sample       BOOLEAN       NOT NULL DEFAULT FALSE, -- written by sample-data.js
  PRIMARY KEY (id),
  KEY idx_bookings_room_dates (room_type, check_in_date, check_out_date),
  KEY idx_bookings_booking_date (booking_date),
  CONSTRAINT chk_bookings_dates CHECK (check_out_date > check_in_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS feedback (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name                VARCHAR(120) NOT NULL,
  email               VARCHAR(255) NOT NULL,
  amenities_rating    TINYINT UNSIGNED NOT NULL,    -- 1-5
  hospitality_rating  TINYINT UNSIGNED NOT NULL,    -- 1-5
  comments            TEXT NULL,
  submitted_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_sample           BOOLEAN  NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  KEY idx_feedback_submitted_at (submitted_at),
  CONSTRAINT chk_feedback_ratings CHECK (amenities_rating BETWEEN 1 AND 5 AND hospitality_rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;
