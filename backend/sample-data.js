// Made-up guests, bookings and feedback from the start of the month five months ago up to `now`,
// so that the manager pages show something on the first start. No row belongs to a real person.
import { addDays, formatDate, formatDateTime } from './dates.js';
import { AMENITIES, buildQuote, freeRooms } from './pricing.js';

const FIRST_NAMES = [
  'Aarav', 'Diya', 'Rohan', 'Sara', 'Vikram', 'Neha', 'Kabir', 'Meera', 'Ishita', 'Karan', 'Pooja', 'Farid',
  'Ananya', 'Dev', 'Leela', 'Arjun', 'Tara', 'Nikhil', 'Zoya', 'Imran', 'Clara', 'Tomás', 'Mei', 'Joseph',
];
const LAST_NAMES = [
  'Mehta', 'Kapoor', 'Iyer', 'Khan', 'Rao', 'Verma', 'Singh', 'Nair', 'Bose', 'Malhotra', 'Reddy', 'Ali',
  'Pillai', 'Joshi', 'Das', 'Fernandes', 'Chatterjee', 'Gill', 'Weber', 'Costa', 'Lin', 'Thomas', 'Sen', 'Shah',
];
// Amenities rating, hospitality rating, comment
const FEEDBACK = [
  [5, 5, 'Slept well, and the spa was worth it.'],
  [3, 4, 'Airport pickup came 20 minutes late.'],
  [4, 5, 'Breakfast could have more fruit.'],
  [4, 4, null],
  [5, 4, 'The gym was empty at 7 in the morning. Perfect.'],
  [2, 4, 'Hot water took a while on the top floor.'],
  [5, 5, 'They found us a quiet room at the back without being asked.'],
  [4, 3, 'Check-in took half an hour.'],
  [4, 5, null],
  [3, 3, 'Fine for one night. The Wi-Fi dropped twice.'],
  [5, 5, 'The children did not want to leave the pool.'],
  [4, 4, 'Good value for a family of four.'],
];
// Share of the bookings
const ROOMS = [['Single Bed', 0.42], ['Double Bed', 0.3], ['Twin Bed', 0.18], ['Four Bed Suite', 0.1]];
const AMENITY_SHARE = { Spa: 0.22, Gym: 0.18, Breakfast: 0.6, 'Airport Transfer': 0.25 };

// The same numbers on every run, so that a reset really brings the same data back.
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

// `ownStays` are bookings that are already there. The sample data leaves room for them.
export function createSampleData(now, ownStays = []) {
  const random = createRandom(41);
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));
  const pick = (list) => list[between(0, list.length - 1)];
  const pickRoom = () => {
    let rest = random();
    return (ROOMS.find(([, share]) => (rest -= share) < 0) ?? ROOMS[0])[0];
  };

  const stays = [...ownStays];
  const bookings = [];
  const minutesToday = now.getHours() * 60 + now.getMinutes();
  let day = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  for (; formatDate(day) <= formatDate(now); day = addDays(day, 1)) {
    const isToday = formatDate(day) === formatDate(now);
    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    for (let n = between(4, 8) + (isWeekend ? 3 : 0); n > 0; n--) {
      const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
      const minute = isToday ? between(0, minutesToday) : between(8 * 60, 22 * 60);
      const arrival = addDays(day, Math.floor(random() ** 2 * 30));
      const stay = {
        roomType: pickRoom(),
        checkIn: formatDate(arrival),
        checkOut: formatDate(addDays(arrival, between(1, 6))),
        amenities: AMENITIES.filter((a) => random() < AMENITY_SHARE[a.name]).map((a) => a.id),
      };
      const others = stays.filter(
        (s) => s.room_type === stay.roomType && s.check_in_date < stay.checkOut && s.check_out_date > stay.checkIn
      );
      if (freeRooms(stay.roomType, others, stay.checkIn, stay.checkOut) === 0) continue;

      const booking = {
        customer_name: name,
        customer_email: `${name.toLowerCase().replace(' ', '.').replace('á', 'a')}@example.com`,
        customer_phone: `00000 ${String(between(0, 99999)).padStart(5, '0')}`,
        room_type: stay.roomType,
        check_in_date: stay.checkIn,
        check_out_date: stay.checkOut,
        total_price: buildQuote(stay).quote.total,
        amenities: stay.amenities,
        booking_date: formatDateTime(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute)),
      };
      bookings.push(booking);
      stays.push(booking);
    }
  }
  bookings.sort((a, b) => a.booking_date.localeCompare(b.booking_date));

  const feedback = bookings
    .filter((b) => b.check_out_date < formatDate(now) && random() < 0.05)
    .map((b, i) => {
      const [amenities, hospitality, comments] = FEEDBACK[i % FEEDBACK.length];
      return {
        name: b.customer_name,
        email: b.customer_email,
        amenities_rating: amenities,
        hospitality_rating: hospitality,
        comments,
        submitted_at: `${b.check_out_date} ${String(between(10, 21))}:${String(between(10, 59))}:00`,
      };
    });
  return { bookings, feedback };
}
