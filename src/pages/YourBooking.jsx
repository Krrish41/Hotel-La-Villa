import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AMENITIES } from '../../backend/pricing.js';
import { request } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';
import Dialog from '../components/Dialog.jsx';
import { EmailField, Field, Form } from '../components/Form.jsx';
import { RECEPTION } from '../content.js';
import { count, formatDay, formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import Scene from '../villa/Scene.jsx';

// A booking is shown at /your-booking/<number>. The entry in the history of the browser keeps it together with the
// email, so it is still there after a reload, and nobody else can open it with the address alone.
export const bookingPath = (id) => `/your-booking/${id}`;

function CancelDialog({ booking, email, onClose, onCancelled }) {
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const cancel = async () => {
    setError('');
    setSending(true);
    try {
      await request('/api/your-booking/cancel', { method: 'POST', body: { id: booking.id, email } });
      onCancelled();
    } catch (e) {
      setError(e.message);
      setSending(false);
    }
  };

  return (
    <Dialog title={`Cancel booking ${booking.id}?`} onClose={onClose}>
      <p>
        {booking.roomType}, {formatDay(booking.checkIn)} to {formatDay(booking.checkOut)}. The room becomes free for other guests.
        This can’t be undone.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button danger" onClick={cancel} disabled={sending}>
          Cancel booking
        </button>
        <button type="button" className="button quiet" onClick={onClose}>
          Keep booking
        </button>
      </div>
    </Dialog>
  );
}

// `saved` is what the history entry holds: the booking, the email, and whether it was just made or cancelled.
export function BookingCard({ saved }) {
  const { booking, email, isNew, isCancelled } = saved;
  const navigate = useNavigate();
  const [isAsking, setIsAsking] = useState(false);
  const [isGone, setIsGone] = useState(false);

  // The manager may have changed the booking since.
  useEffect(() => {
    if (isCancelled) return undefined;
    let isCurrent = true;
    request('/api/your-booking', { method: 'POST', body: { id: booking.id, email } }).then(
      (now) => {
        if (isCurrent && JSON.stringify(now) !== JSON.stringify(booking)) navigate('.', { replace: true, state: { ...saved, booking: now } });
      },
      (error) => isCurrent && setIsGone(error.status === 404),
    );
    return () => {
      isCurrent = false;
    };
  }, [booking, email, isCancelled, navigate, saved]);

  const extras = AMENITIES.filter((a) => booking.amenities.includes(a.id));
  const another = (
    <Link to="/booking" className="button quiet">
      Book another room
    </Link>
  );
  if (isCancelled || isGone) {
    return (
      <section className="panel cancelled" role="status">
        <h2>{isCancelled ? 'Your booking is cancelled' : 'This booking is no longer there'}</h2>
        <p>
          {isCancelled
            ? `Booking ${booking.id}, ${booking.roomType}, ${formatDay(booking.checkIn)} to ${formatDay(booking.checkOut)}. The room is free again.`
            : `Booking ${booking.id} was deleted in the meantime.`}
        </p>
        <div className="actions">{another}</div>
      </section>
    );
  }
  return (
    <section className="panel booked" role={isNew ? 'status' : undefined}>
      <h2>{isNew ? 'Your room is booked' : 'Your booking'}</h2>
      <dl>
        <dt>Booking number</dt>
        <dd className="booking-number">{booking.id}</dd>
        <dt>Room</dt>
        <dd>{booking.roomType}</dd>
        <dt>Stay</dt>
        <dd>
          {formatDay(booking.checkIn)} to {formatDay(booking.checkOut)}
          <br />
          {count(booking.nights, 'night')}
        </dd>
        {extras.length > 0 && (
          <>
            <dt>Extras</dt>
            <dd>
              {extras.map((a) => (
                <span key={a.id}>
                  {a.name} {formatMoney(a.price)}
                </span>
              ))}
            </dd>
          </>
        )}
        <dt>Total</dt>
        <dd>{formatMoney(booking.totalPrice)}</dd>
      </dl>
      <p>No email is sent. With the number and your email you find the booking again under “Your booking”.</p>
      <div className="actions">
        <CopyButton text={String(booking.id)} label="Copy number" />
        {another}
        {booking.canCancel && (
          <button type="button" className="button quiet" onClick={() => setIsAsking(true)}>
            Cancel booking
          </button>
        )}
      </div>
      {isAsking && (
        <CancelDialog
          booking={booking}
          email={email}
          onClose={() => setIsAsking(false)}
          onCancelled={() => navigate('.', { replace: true, state: { booking, email, isCancelled: true } })}
        />
      )}
    </section>
  );
}

export default function FindBooking({ id = '' }) {
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useTitle('Your booking');

  const find = async (event) => {
    const { number, email } = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    try {
      const booking = await request('/api/your-booking', { method: 'POST', body: { id: number, email } });
      navigate(bookingPath(booking.id), { replace: Boolean(id), state: { booking, email } });
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="full-scene">
      <Scene {...RECEPTION} eager />
      <Form className="panel login" onSubmit={find}>
        <h1>Your booking</h1>
        <p>Look at your booking or cancel it.</p>
        <Field
          label="Booking number"
          name="number"
          inputMode="numeric"
          pattern="\s*\d+\s*"
          maxLength={12}
          autoComplete="off"
          defaultValue={id}
          missing="Enter the booking number."
          wrong="A booking number has only digits."
        />
        <EmailField autoComplete="email" missing="Enter the email of the booking." />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button">Show booking</button>
      </Form>
    </div>
  );
}
