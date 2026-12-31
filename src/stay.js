import { parseDate } from '../backend/dates.js';

// The stay in the address (?checkIn=2027-03-20&checkOut=2027-03-23), or null if it is missing or impossible.
export function readStay(searchParams) {
  const checkIn = parseDate(searchParams.get('checkIn'));
  const checkOut = parseDate(searchParams.get('checkOut'));
  return checkIn && checkOut && checkIn < checkOut ? { checkIn, checkOut } : null;
}
