import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { formatDate } from '../../backend/dates.js';
import { AMENITIES, ROOM_RATES, buildQuote } from '../../backend/pricing.js';
import { DEMO_MODE, request } from '../api.js';
import { shift } from '../components/Calendar.jsx';
import { EmailField, Field, Form, PhoneField } from '../components/Form.jsx';
import StayForm from '../components/StayForm.jsx';
import { ROOMS } from '../content.js';
import { count, formatMoney } from '../format.js';
import { readStay } from '../stay.js';
import { useTitle } from '../useTitle.js';
import Scene from '../villa/Scene.jsx';
import Sun from '../villa/Sun.jsx';
import NotFound from './NotFound.jsx';
import FindBooking, { BookingCard, bookingPath } from './YourBooking.jsx';

function BookingForm({ room, stay, onBooked }) {
  const [amenities, setAmenities] = useState([]);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const { quote, problem } = buildQuote({ roomType: room.type, ...stay, amenities });

  const toggle = (id) => setAmenities((old) => (old.includes(id) ? old.filter((a) => a !== id) : [...old, id]));

  const book = async (event) => {
    const { name, email, phone } = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setSending(true);
    try {
      onBooked(
        await request('/api/bookings', { method: 'POST', body: { name, email, phone, roomType: room.type, ...stay, amenities } }),
        email,
      );
    } catch (e) {
      setError(e.message);
      setSending(false);
    }
  };

  if (problem) return <p className="error">{problem} Choose other dates above.</p>;
  return (
    <Form className="booking" onSubmit={book}>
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
      <Field label="Name" name="name" maxLength={120} autoComplete="name" missing="Enter your name." />
      <div className="pair">
        <EmailField autoComplete="email" missing="Enter your email." />
        <PhoneField autoComplete="tel" missing="Enter your phone number." />
      </div>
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
      {DEMO_MODE && <small>Demo: the hotel doesn’t exist, and nothing is charged.</small>}
    </Form>
  );
}

// A room with the form that books it, or with a booking that was made.
export default function Room() {
  const { slug, id } = useParams();
  const { state: saved } = useLocation();
  const navigate = useNavigate();
  const room = ROOMS.find((r) => (id ? r.type === saved?.booking?.roomType : r.slug === slug));
  const [searchParams, setSearchParams] = useSearchParams();
  const today = formatDate(new Date());
  const stay = readStay(searchParams) ?? { checkIn: today, checkOut: shift(today, 1) };
  useTitle(id ? 'Your booking' : room?.type);

  if (id && !room) return <FindBooking key={id} id={id} />;
  if (!room) return <NotFound />;
  // The room stays in the window while the booking scrolls over it.
  return (
    <div className="room-page words-on-wall">
      <div className="room-behind">
        <Scene name={room.slug} alt={room.alt} eager />
        <Sun inWindow />
      </div>
      <div className="on-scene">
        <h1 className="display">{room.type}</h1>
        <p>
          <strong>{formatMoney(ROOM_RATES[room.type])}</strong> a night
        </p>
      </div>
      {id ? (
        <BookingCard key={id} saved={saved} />
      ) : (
        <div className="panel">
          <p>{room.summary}</p>
          <ul className="details">
            {room.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
          <StayForm {...stay} roomType={room.type} onChange={(next) => setSearchParams(next, { replace: true })} />
          <BookingForm room={room} stay={stay} onBooked={(booking, email) => navigate(bookingPath(booking.id), { replace: true, state: { booking, email, isNew: true } })} />
        </div>
      )}
    </div>
  );
}
