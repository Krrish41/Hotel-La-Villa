import { useState } from 'react';
import { Link, createSearchParams, useNavigate } from 'react-router-dom';
import { AMENITIES, ROOM_RATES } from '../../backend/pricing.js';
import Photo from '../components/Photo.jsx';
import StayForm from '../components/StayForm.jsx';
import { AMENITY_PAGES } from '../content.js';
import { formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import Arrival from '../villa/Arrival.jsx';
import RoomWalk from '../villa/RoomWalk.jsx';
import { SceneStill } from '../villa/Scene.jsx';

const LOWEST_RATE = Math.min(...Object.values(ROOM_RATES));

// Large words, and behind them the picture of the one that is pointed at.
function Extras() {
  const names = Object.keys(AMENITY_PAGES);
  const [shown, setShown] = useState('swimming');
  return (
    <section className="extras">
      {names.map((name) => {
        const { scene, photo } = AMENITY_PAGES[name];
        return (
          <div key={name} className={name === shown ? 'behind shown' : 'behind'}>
            {scene ? <SceneStill {...scene} shot="wide" /> : <Photo photo={photo} loading="lazy" />}
          </div>
        );
      })}
      <div className="words">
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
            From <strong>{formatMoney(LOWEST_RATE)}</strong> a night. See which rooms are free on your dates.
          </p>
          <StayForm onSubmit={(stay) => navigate(`/booking?${createSearchParams(stay)}`)} />
        </div>
      </Arrival>
      <RoomWalk />
      <Extras />
    </>
  );
}
