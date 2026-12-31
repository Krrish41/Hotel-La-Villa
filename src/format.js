const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const day = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const month = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const formatMoney = (amount) => rupees.format(amount);

// Takes 'YYYY-MM-DD', with or without a time behind it.
export const formatDay = (date) => day.format(new Date(`${date.slice(0, 10)}T00:00:00Z`));

// Takes 'YYYY-MM'.
export const formatMonth = (value) => month.format(new Date(`${value}-01T00:00:00Z`));

export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
