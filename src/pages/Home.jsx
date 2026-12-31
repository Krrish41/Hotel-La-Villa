import { Link, createSearchParams, useNavigate } from 'react-router-dom';
import { ROOM_RATES } from '../../backend/pricing.js';
import Photo from '../components/Photo.jsx';
import StayForm from '../components/StayForm.jsx';
import { PHOTOS, ROOMS } from '../content.js';
import { formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';

export default function Home() {
  const navigate = useNavigate();
  useTitle();

  return (
    <>
      <section className="hero">
        <Photo photo={PHOTOS.courtyard} fetchPriority="high" />
        <div className="hero-text">
          <h1>100 rooms around a courtyard</h1>
          <p>From {formatMoney(ROOM_RATES['Single Bed'])} a night. See which rooms are free on your dates.</p>
          <StayForm onSubmit={(stay) => navigate(`/booking?${createSearchParams(stay)}`)} />
        </div>
      </section>

      <section className="page">
        <h2>Rooms and rates</h2>
        <table className="rates">
          <thead>
            <tr>
              <th scope="col">Room</th>
              <th scope="col" className="number">
                Per night
              </th>
            </tr>
          </thead>
          <tbody>
            {ROOMS.map((room) => (
              <tr key={room.slug}>
                <td>
                  <Link to={`/rooms/${room.slug}`}>{room.type}</Link>
                  <span>{room.summary}</span>
                </td>
                <td className="number">{formatMoney(ROOM_RATES[room.type])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
