import { useState } from 'react';
import { Link, createSearchParams, useNavigate } from 'react-router-dom';
import { AMENITIES, ROOM_CAPACITY, ROOM_RATES } from '../../backend/pricing.js';
import Photo from '../components/Photo.jsx';
import StayForm from '../components/StayForm.jsx';
import { AMENITY_PAGES, ROOMS } from '../content.js';
import { count, formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import Arrival from '../villa/Arrival.jsx';

const LOWEST_RATE = Math.min(...Object.values(ROOM_RATES));

function RoomScene({ room }) {
  return (
    <li className="room-scene">
      <Photo photo={room.photo} loading="lazy" />
      <div>
        <h2 className="display">{room.type}</h2>
        <p>{room.summary}</p>
        <p>
          <strong>{formatMoney(ROOM_RATES[room.type])}</strong> a night, {count(ROOM_CAPACITY[room.type], 'room')} of this kind
        </p>
        <Link className="button" to={`/rooms/${room.slug}`}>
          See {room.type}
        </Link>
      </div>
    </li>
  );
}

// Large words, and behind them the photo of the one that is pointed at.
function Extras() {
  const names = Object.keys(AMENITY_PAGES);
  const [shown, setShown] = useState('swimming');
  return (
    <section className="extras">
      {names.map((name) => (
        <Photo key={name} photo={AMENITY_PAGES[name].photo} loading="lazy" className={name === shown ? 'shown' : undefined} />
      ))}
      <div>
        <h2>Also in the hotel</h2>
        <ul>
          {names.map((name) => {
            const { title, amenity } = AMENITY_PAGES[name];
            const price = AMENITIES.find((a) => a.name === amenity)?.price;
            return (
              <li key={name}>
                <Link className="display" to={`/${name}`} onPointerEnter={() => setShown(name)} onFocus={() => setShown(name)}>
                  {title}
                </Link>
                <span>{price ? `${formatMoney(price)} per stay` : 'Free for all guests'}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export default function Home() {
  const navigate = useNavigate();
  useTitle();

  return (
    <>
      <Arrival>
        <div className="stay-bar">
          <p>
            A hotel with 100 rooms, from <strong>{formatMoney(LOWEST_RATE)}</strong> a night. See which are free on your dates.
          </p>
          <StayForm onSubmit={(stay) => navigate(`/booking?${createSearchParams(stay)}`)} />
        </div>
      </Arrival>
      <ul className="room-scenes">
        {ROOMS.map((room) => (
          <RoomScene key={room.slug} room={room} />
        ))}
      </ul>
      <Extras />
    </>
  );
}
