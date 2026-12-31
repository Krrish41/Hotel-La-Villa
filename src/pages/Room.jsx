import { useState } from 'react';
import { Link, createSearchParams, useParams, useSearchParams } from 'react-router-dom';
import { AMENITIES, ROOM_RATES, buildQuote } from '../../backend/pricing.js';
import { DEMO_MODE, request } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';
import Photo from '../components/Photo.jsx';
import StayForm from '../components/StayForm.jsx';
import { ROOMS } from '../content.js';
import { count, formatDay, formatMoney } from '../format.js';
import { readStay } from '../stay.js';
import { useTitle } from '../useTitle.js';
import NotFound from './NotFound.jsx';

function Confirmation({ booking, stay }) {
  return (
    <section className="panel booked" role="status">
      <h2>Your room is booked</h2>
      <dl>
        <dt>Booking number</dt>
        <dd className="booking-number">
          {booking.id}
          <CopyButton text={String(booking.id)} name="booking number" />
        </dd>
        <dt>Room</dt>
        <dd>{booking.roomType}</dd>
        <dt>Stay</dt>
        <dd>
          {formatDay(stay.checkIn)} to {formatDay(stay.checkOut)}
          <br />
          {count(booking.nights, 'night')}
        </dd>
        <dt>Total</dt>
        <dd>{formatMoney(booking.totalPrice)}</dd>
      </dl>
      <p>
        {DEMO_MODE
          ? 'This is a demo: the booking is saved in this browser, and no email is sent.'
          : 'Write down the booking number. No email is sent.'}
      </p>
      <Link to="/booking">Book another room</Link>
    </section>
  );
}

function BookingForm({ room, stay, onBooked }) {
  const [amenities, setAmenities] = useState([]);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const { quote, problem } = buildQuote({ roomType: room.type, ...stay, amenities });

  const toggle = (id) => setAmenities((old) => (old.includes(id) ? old.filter((a) => a !== id) : [...old, id]));

  const book = async (event) => {
    event.preventDefault();
    const { name, email, phone } = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setSending(true);
    try {
      onBooked(
        await request('/api/bookings', { method: 'POST', body: { name, email, phone, roomType: room.type, ...stay, amenities } }),
      );
    } catch (e) {
      setError(e.message);
      setSending(false);
    }
  };

  if (problem) return <p className="error">{problem} Choose other dates above.</p>;
  return (
    <form className="panel" onSubmit={book}>
      <h2>Book this room</h2>
      <fieldset>
        <legend>Extras for the whole stay</legend>
        {AMENITIES.map((a) => (
          <label key={a.id} className="check">
            <input type="checkbox" checked={amenities.includes(a.id)} onChange={() => toggle(a.id)} />
            {a.name}
            <span>{formatMoney(a.price)}</span>
          </label>
        ))}
      </fieldset>
      <label>
        Name
        <input name="name" required maxLength={120} autoComplete="name" />
      </label>
      <label>
        Email
        <input name="email" type="email" required maxLength={255} autoComplete="email" />
      </label>
      <label>
        Phone number
        <input
          name="phone"
          type="tel"
          required
          maxLength={32}
          pattern="\+?[0-9\s\-]{7,}"
          title="At least 7 digits"
          autoComplete="tel"
        />
      </label>
      <p className="total">
        <strong>{formatMoney(quote.total)}</strong> for {count(quote.nights, 'night')}
        {amenities.length > 0 && ` and ${count(amenities.length, 'extra')}`}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={sending}>
        {sending ? 'Booking…' : `Book for ${formatMoney(quote.total)}`}
      </button>
    </form>
  );
}

export default function Room() {
  const { slug } = useParams();
  const room = ROOMS.find((r) => r.slug === slug);
  const [searchParams, setSearchParams] = useSearchParams();
  const [booking, setBooking] = useState(null);
  const stay = readStay(searchParams);
  useTitle(room?.type);

  if (!room) return <NotFound />;
  return (
    <div className="split">
      <div className="split-photo">
        <Photo photo={room.photo} />
        <h1 className="display">{room.type}</h1>
      </div>
      <div className="split-text">
        <p>
          {room.summary} <strong>{formatMoney(ROOM_RATES[room.type])}</strong> a night.
        </p>
        <ul>
          {room.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
        {booking ? (
          <Confirmation {...booking} />
        ) : (
          <>
            <StayForm
              key={searchParams.toString()}
              {...stay}
              submitLabel="Use these dates"
              quiet={!!stay}
              onSubmit={setSearchParams}
            />
            {stay ? (
              <BookingForm room={room} stay={stay} onBooked={(answer) => setBooking({ booking: answer, stay })} />
            ) : (
              <p>Choose your dates to see the price and book.</p>
            )}
          </>
        )}
        <Link to={`/booking${stay ? `?${createSearchParams(stay)}` : ''}`}>See all rooms</Link>
      </div>
    </div>
  );
}
