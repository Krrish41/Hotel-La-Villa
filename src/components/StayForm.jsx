import { useState } from 'react';
import { addDays, formatDate } from '../../backend/dates.js';

const dayAfter = (date) => formatDate(addDays(new Date(`${date}T12:00:00`), 1));

export default function StayForm({ checkIn: savedCheckIn, checkOut: savedCheckOut, submitLabel = 'Show free rooms', quiet, onSubmit }) {
  const today = formatDate(new Date());
  const [checkIn, setCheckIn] = useState(savedCheckIn ?? today);
  const [checkOut, setCheckOut] = useState(savedCheckOut ?? dayAfter(today));

  const changeCheckIn = (date) => {
    setCheckIn(date);
    if (date && date >= checkOut) setCheckOut(dayAfter(date));
  };
  const submit = (event) => {
    event.preventDefault();
    onSubmit({ checkIn, checkOut });
  };

  return (
    <form className="stay-form" onSubmit={submit}>
      <label>
        Check-in
        <input type="date" required min={today} value={checkIn} onChange={(e) => changeCheckIn(e.target.value)} />
      </label>
      <label>
        Check-out
        <input
          type="date"
          required
          min={checkIn && dayAfter(checkIn)}
          value={checkOut}
          onChange={(e) => setCheckOut(e.target.value)}
        />
      </label>
      <button className={quiet ? 'button quiet' : 'button'}>{submitLabel}</button>
    </form>
  );
}
