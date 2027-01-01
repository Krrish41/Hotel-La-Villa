import { useState } from 'react';
import { Link } from 'react-router-dom';
import { nightsBetween } from '../../backend/dates.js';
import { AMENITIES, ROOM_CAPACITY, ROOM_RATES } from '../../backend/pricing.js';
import { useApi } from '../api.js';
import Dialog from '../components/Dialog.jsx';
import { count, formatDay, formatMoney } from '../format.js';
import Loaded from './Loaded.jsx';

const TYPES = Object.keys(ROOM_CAPACITY);

// What the total of a booking is made of. A manager may have set another total by hand.
function Bill({ booking }) {
  const nights = nightsBetween(booking.check_in_date, booking.check_out_date);
  const extras = AMENITIES.filter((a) => booking.amenities.includes(a.id));
  const room = nights * ROOM_RATES[booking.room_type];
  const usual = room + extras.reduce((sum, a) => sum + a.price, 0);
  return (
    <table className="bill">
      <caption>Payment</caption>
      <tbody>
        <tr>
          <th scope="row">
            {count(nights, 'night')} at {formatMoney(ROOM_RATES[booking.room_type])}
          </th>
          <td className="number">{formatMoney(room)}</td>
        </tr>
        {extras.map((a) => (
          <tr key={a.id}>
            <th scope="row">{a.name}</th>
            <td className="number">{formatMoney(a.price)}</td>
          </tr>
        ))}
        {usual !== booking.total_price && (
          <tr>
            <th scope="row">Changed by the manager</th>
            <td className="number">{formatMoney(booking.total_price - usual)}</td>
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">To pay at the reception</th>
          <td className="number">{formatMoney(booking.total_price)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function RoomDialog({ room, date, onClose }) {
  const { number, type, floor, guest, next } = room;
  return (
    <Dialog title={`Room ${number}`} className={guest ? 'room-dialog lit' : 'room-dialog'} onClose={onClose}>
      <p>
        {type}, floor {floor}. {guest ? 'Taken tonight.' : 'Free tonight.'}
      </p>
      {guest && (
        <>
          <dl>
            <dt>Guest</dt>
            <dd>{guest.customer_name}</dd>
            <dt>Contact</dt>
            <dd>
              {guest.customer_email}
              <br />
              {guest.customer_phone}
            </dd>
            <dt>Check-in</dt>
            <dd>
              {formatDay(guest.check_in_date)}
              {guest.check_in_date === date && ', today'}
            </dd>
            <dt>Check-out</dt>
            <dd>{formatDay(guest.check_out_date)}</dd>
            <dt>Booking</dt>
            <dd>
              Number {guest.id}, made on {formatDay(guest.booking_date)}
            </dd>
          </dl>
          <Bill booking={guest} />
        </>
      )}
      <p>
        {next
          ? `Next guest: ${next.customer_name}, ${formatDay(next.check_in_date)} to ${formatDay(next.check_out_date)}.`
          : 'No later booking for this room yet.'}
      </p>
      <div className="actions">
        {guest && (
          <Link className="button" to={`/userdetails?email=${encodeURIComponent(guest.customer_email)}&checkIn=${guest.check_in_date}`}>
            Open in Bookings
          </Link>
        )}
        <button type="button" className="button quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

// The hotel at night: one window per room, and light where a guest sleeps. A click opens the room.
export default function HouseTonight({ staffAvailable, refreshMs }) {
  const plan = useApi('/api/admin/rooms', refreshMs);
  const [open, setOpen] = useState(null);

  return (
    <Loaded result={plan}>
      {({ date, rooms }) => {
        const taken = rooms.filter((r) => r.guest);
        const order = new Map(taken.map((r, i) => [r.number, (i * 23) % taken.length]));
        // The top floor comes first.
        const floors = Object.values(Object.groupBy(rooms, (r) => r.floor)).reverse();
        const room = rooms.find((r) => r.number === open);
        return (
          <section className="house">
            <h2>
              <span className="display">{taken.length}</span> of {rooms.length} rooms are taken tonight
            </h2>
            <ul>
              {TYPES.map((type) => (
                <li key={type} style={{ '--columns': floors[0].filter((r) => r.type === type).length }}>
                  <div className="windows">
                    {floors.flatMap((floor) =>
                      floor
                        .filter((r) => r.type === type)
                        .map((r) => (
                          <button
                            key={r.number}
                            type="button"
                            className={r.guest ? 'lit' : undefined}
                            style={{ '--order': order.get(r.number) }}
                            aria-label={`Room ${r.number}, ${type}, ${r.guest ? r.guest.customer_name : 'free'}`}
                            onClick={() => setOpen(r.number)}
                          >
                            <i aria-hidden="true" />
                            <span aria-hidden="true">{r.number}</span>
                          </button>
                        )),
                    )}
                  </div>
                  <p>
                    <strong>{type}</strong>
                    <span>
                      {taken.filter((r) => r.type === type).length} of {ROOM_CAPACITY[type]} taken
                    </span>
                  </p>
                </li>
              ))}
            </ul>
            <p>
              Each window is a room, and the lit ones are taken. Open one to see its guest. Two of the 200 staff are planned for
              each room taken, so {staffAvailable} are free.
            </p>
            {room && <RoomDialog room={room} date={date} onClose={() => setOpen(null)} />}
          </section>
        );
      }}
    </Loaded>
  );
}
