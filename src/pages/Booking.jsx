import { Link, createSearchParams, useSearchParams } from 'react-router-dom';
import { nightsBetween } from '../../backend/dates.js';
import { ROOM_RATES } from '../../backend/pricing.js';
import { useApi } from '../api.js';
import StayForm from '../components/StayForm.jsx';
import { ROOMS } from '../content.js';
import { count, formatMoney } from '../format.js';
import { readStay } from '../stay.js';
import { useTitle } from '../useTitle.js';
import { SceneStill, wallOf } from '../villa/Scene.jsx';

function freeText(rooms) {
  if (rooms === 0) return 'Sold out for these dates';
  return rooms <= 5 ? `Only ${count(rooms, 'room')} left` : `${rooms} rooms free`;
}

function Door({ room, stay, free }) {
  const nights = stay && nightsBetween(stay.checkIn, stay.checkOut);
  return (
    <li className={free === 0 ? 'door full' : 'door'}>
      <div className="arch" style={wallOf(`${room.slug}-tall`)}>
        <SceneStill name={room.slug} alt={room.alt} />
      </div>
      <div className="door-text">
        <h2>
          {free === 0 ? room.type : <Link to={`/rooms/${room.slug}${stay ? `?${createSearchParams(stay)}` : ''}`}>{room.type}</Link>}
        </h2>
        <p className="summary">{room.summary}</p>
        <p>
          <strong>{formatMoney(ROOM_RATES[room.type] * (nights ?? 1))}</strong>
          {stay ? ` for ${count(nights, 'night')}` : ' a night'}
        </p>
        {free !== undefined && <p>{freeText(free)}</p>}
      </div>
    </li>
  );
}

// A corridor with four open doors. The one that is pointed at opens wider.
export default function Booking() {
  const [searchParams, setSearchParams] = useSearchParams();
  const stay = readStay(searchParams);
  const { data, error, reload } = useApi(stay && `/api/availability?${createSearchParams(stay)}`);
  useTitle('Rooms');

  return (
    <div className="corridor">
      <div className="corridor-head">
        <h1>Rooms</h1>
        <StayForm key={searchParams.toString()} {...stay} submitLabel={stay ? 'Use these dates' : undefined} onSubmit={setSearchParams} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button type="button" className="link" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      <ul className="doors-row">
        {ROOMS.map((room) => (
          <Door key={room.slug} room={room} stay={stay} free={data?.free[room.type]} />
        ))}
      </ul>
      <p className="have-booked">
        Booked already? <Link to="/your-booking">See or cancel your booking</Link>
      </p>
    </div>
  );
}
