import { Link, createSearchParams, useSearchParams } from 'react-router-dom';
import { nightsBetween } from '../../backend/dates.js';
import { ROOM_RATES } from '../../backend/pricing.js';
import { useApi } from '../api.js';
import Photo from '../components/Photo.jsx';
import StayForm from '../components/StayForm.jsx';
import { ROOMS } from '../content.js';
import { count, formatDay, formatMoney } from '../format.js';
import { readStay } from '../stay.js';
import { useTitle } from '../useTitle.js';

function freeText(rooms) {
  if (rooms === 0) return 'Sold out for these dates';
  return rooms <= 5 ? `Only ${count(rooms, 'room')} left` : `${rooms} rooms free`;
}

function RoomRow({ room, stay, free }) {
  const nights = stay && nightsBetween(stay.checkIn, stay.checkOut);
  return (
    <li className="room-row">
      <Photo photo={room.photo} loading="lazy" />
      <div>
        <h2>{room.type}</h2>
        <p>{room.summary}</p>
        {free !== undefined && <p className={free === 0 ? 'warning' : undefined}>{freeText(free)}</p>}
      </div>
      <div className="room-price">
        <p>
          <strong>{formatMoney(ROOM_RATES[room.type] * (nights ?? 1))}</strong>
          {stay ? ` for ${count(nights, 'night')}` : ' a night'}
        </p>
        {free !== 0 && (
          <Link className="button quiet" to={`/rooms/${room.slug}${stay ? `?${createSearchParams(stay)}` : ''}`}>
            {stay ? `Book ${room.type}` : `See ${room.type}`}
          </Link>
        )}
      </div>
    </li>
  );
}

export default function Booking() {
  const [searchParams, setSearchParams] = useSearchParams();
  const stay = readStay(searchParams);
  const { data, error, reload } = useApi(stay && `/api/availability?${createSearchParams(stay)}`);
  useTitle('Rooms');

  return (
    <div className="page">
      <h1>Rooms</h1>
      <StayForm key={searchParams.toString()} {...stay} onSubmit={setSearchParams} />
      {stay ? (
        <p>
          {formatDay(stay.checkIn)} to {formatDay(stay.checkOut)}
        </p>
      ) : (
        <p>Choose your dates to see which rooms are free.</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button type="button" className="link" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      <ul className="room-list">
        {ROOMS.map((room) => (
          <RoomRow key={room.slug} room={room} stay={stay} free={data?.free[room.type]} />
        ))}
      </ul>
    </div>
  );
}
