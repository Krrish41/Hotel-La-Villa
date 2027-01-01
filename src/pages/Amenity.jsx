import { Link } from 'react-router-dom';
import { AMENITIES } from '../../backend/pricing.js';
import Photo from '../components/Photo.jsx';
import { AMENITY_PAGES } from '../content.js';
import { formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import { clock, setHour, useHour } from '../villa/hour.js';
import Scene from '../villa/Scene.jsx';
import Sun from '../villa/Sun.jsx';

// Open or closed at the hour of the page, with a way to the time when it is open.
function OpenNow({ open: [from, to] }) {
  const hour = useHour();
  const isOpen = hour >= from && hour < to;
  return (
    <p className="open-now">
      <strong>
        {clock(hour)}: {isOpen ? 'open' : 'closed'}
      </strong>
      {isOpen ? (
        <span>until {clock(to)}</span>
      ) : (
        <button type="button" className="link" onClick={() => setHour(from + 1)}>
          Set the time to {clock(from + 1)}
        </button>
      )}
    </p>
  );
}

export default function Amenity({ name }) {
  const { title, scene, photo, focus, text, amenity, open } = AMENITY_PAGES[name];
  const price = AMENITIES.find((a) => a.name === amenity)?.price;
  useTitle(title);

  return (
    <div className="full-scene above-text">
      {scene ? <Scene {...scene} eager /> : <Photo photo={photo} style={{ objectPosition: focus }} />}
      <Sun inWindow />
      <div className="on-scene">
        <h1 className="display">{title}</h1>
        <OpenNow open={open} />
        <p>{text}</p>
        {price && (
          <p>
            <strong>{formatMoney(price)}</strong> per stay. You can add it when you book a room.
          </p>
        )}
        <Link className="button" to="/booking">
          See rooms
        </Link>
      </div>
    </div>
  );
}
