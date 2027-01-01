import { useEffect } from 'react';
import { Link, createSearchParams, useNavigate } from 'react-router-dom';
import { AMENITIES, ROOM_RATES } from '../../backend/pricing.js';
import Photo, { preparePhoto } from '../components/Photo.jsx';
import StayForm from '../components/StayForm.jsx';
import { AMENITY_PAGES } from '../content.js';
import { formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import Arrival from '../villa/Arrival.jsx';
import RoomWalk from '../villa/RoomWalk.jsx';
import { SceneStill } from '../villa/Scene.jsx';

const LOWEST_RATE = Math.min(...Object.values(ROOM_RATES));

// Four places side by side, each a link over its whole picture
function Places() {
  // A fast visitor is down here before pictures that load on sight. Whoever doesn't scroll loads none of them.
  useEffect(() => {
    const prepare = () => Object.values(AMENITY_PAGES).forEach(({ photo }) => photo && preparePhoto(photo));
    addEventListener('scroll', prepare, { once: true, passive: true });
    return () => removeEventListener('scroll', prepare);
  }, []);

  return (
    <section className="places" aria-labelledby="places">
      <h2 id="places" className="visually-hidden">
        Also in the hotel
      </h2>
      <ul>
        {Object.entries(AMENITY_PAGES).map(([name, { title, scene, photo, amenity }]) => {
          const price = AMENITIES.find((a) => a.name === amenity)?.price;
          return (
            <li key={name}>
              <Link to={`/${name}`}>
                <span className={`place-picture ${name}`}>
                  {scene ? <SceneStill name={scene.name} shot="wide" alt="" /> : <Photo photo={photo} alt="" loading="lazy" />}
                </span>
                <b>{title}</b>
                <span>{price ? `${formatMoney(price)} per stay` : 'Free for all guests'}</span>
              </Link>
            </li>
          );
        })}
      </ul>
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
      <Places />
    </>
  );
}
