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
    <div className="page">
      <h1>{title}</h1>
      <Photo photo={photo} className="wide-photo" style={{ objectPosition: focus }} />
      <p>{text}</p>
      {price && <p>{formatMoney(price)} per stay. You can add it when you book a room.</p>}
      <Link to="/booking">See rooms</Link>
    </div>
  );
}
