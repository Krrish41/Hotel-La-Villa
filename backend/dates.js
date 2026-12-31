// Dates are 'YYYY-MM-DD' and times 'YYYY-MM-DD HH:MM:SS', both in the time zone of the server
// (or of the visitor's browser in the demo). Strings in this format sort in date order.
const pad = (n) => String(n).padStart(2, '0');

export const formatDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const formatDateTime = (d) =>
  `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Returns the date, or null if it is malformed or not in the calendar (30 February).
export function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : null;
}

export const nightsBetween = (checkIn, checkOut) =>
  (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000;
