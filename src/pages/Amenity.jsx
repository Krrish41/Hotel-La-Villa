import { Link } from 'react-router-dom';
import { AMENITIES } from '../../backend/pricing.js';
import Photo from '../components/Photo.jsx';
import { AMENITY_PAGES } from '../content.js';
import { formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';

export default function Amenity({ name }) {
  const { title, photo, focus, text, amenity } = AMENITY_PAGES[name];
  const price = AMENITIES.find((a) => a.name === amenity)?.price;
  useTitle(title);

  return (
    <div className="full-scene">
      <Photo photo={photo} style={{ objectPosition: focus }} />
      <div>
        <h1 className="display">{title}</h1>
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
