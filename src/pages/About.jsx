import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROOMS as ALL_ROOMS } from '../../backend/pricing.js';
import { DEMO_MODE } from '../api.js';
import Photo from '../components/Photo.jsx';
import ResetDemo from '../components/ResetDemo.jsx';
import { AMENITY_PAGES, PHOTOS, RECEPTION, ROOMS } from '../content.js';
import { useTitle } from '../useTitle.js';
import FiveLights from '../villa/FiveLights.jsx';
import { TIMES, clock, setHour, timeOf, useHour } from '../villa/hour.js';
import Scene, { SceneStill, prepareScene } from '../villa/Scene.jsx';
import Sun from '../villa/Sun.jsx';
import VillaView from '../villa/VillaView.jsx';

const { dining, spa, gym, swimming } = AMENITY_PAGES;
const hours = ({ open: [from, to] }) => `from ${clock(from)} to ${clock(to)}`;
const room = (slug) => {
  const { alt } = ROOMS.find((r) => r.slug === slug);
  return { name: slug, alt };
};

// What belongs to the house, and where in the picture of the villa it is, in percent of its width and height
const POINTS = [
  { name: 'Rooms', at: [37.8, 54.6], scene: room('twin-bed'), text: `${ALL_ROOMS.length} rooms in four sizes. Each size has walls in a colour of its own.`, to: '/booking', link: 'See the rooms' },
  { name: 'Spa', at: [62.2, 54.6], photo: spa.photo, text: `Treatments by appointment, ${hours(spa)}.`, to: '/spa', link: 'See the spa' },
  { name: 'Breakfast', at: [37.8, 77.4], scene: dining.scene, text: `A buffet on one long table, ${hours(dining)}.`, to: '/dining', link: 'See breakfast' },
  { name: 'Reception', at: [50, 75], scene: RECEPTION, text: 'Right behind the gate, with a board for a hundred keys.', to: '/feedback', link: 'Write in the guest book' },
  { name: 'Gym', at: [62.2, 77.4], photo: gym.photo, text: `Treadmills and weight machines, ${hours(gym)}.`, to: '/gym', link: 'See the gym' },
  { name: 'Pool', at: [50, 88], photo: swimming.photo, text: `Open ${hours(swimming)}, free for all guests.`, to: '/swimming', link: 'See the pool' },
];

// One day, told by the light: every time of day has its own place in the house.
const DAY = {
  Morning: { scene: dining.scene, text: 'Breakfast is ready from seven, and the sun comes in low over the table.' },
  Noon: { scene: room('four-bed-suite'), text: 'Everybody is out. Only the light of the three windows wanders through the suite.' },
  Evening: { scene: RECEPTION, text: 'One after the other, the guests come back and ask for their keys.' },
  Night: { scene: room('double-bed'), text: 'The lamps beside the bed are on, and the moon draws the window on the wall.' },
};

function Tour() {
  const [chosen, setChosen] = useState(POINTS[0]);
  return (
    <section className="tour">
      <div className="view">
        <div className="scene">
          <VillaView />
          <div className="sky-title">
            <Sun />
          </div>
          {POINTS.map((point) => (
            <button
              key={point.name}
              type="button"
              className="point"
              aria-pressed={point === chosen}
              style={{ left: `${point.at[0]}%`, top: `${point.at[1]}%` }}
              onClick={() => setChosen(point)}
            >
              <span>{point.name}</span>
            </button>
          ))}
        </div>
      </div>
      <h1>One house, a hundred rooms</h1>
      <div className="place-card" aria-live="polite">
        <div key={chosen.name}>
          {chosen.scene ? <SceneStill name={chosen.scene.name} shot="wide" alt={chosen.scene.alt} eager /> : <Photo photo={chosen.photo} />}
        </div>
        <h2>{chosen.name}</h2>
        <p>{chosen.text}</p>
        <Link to={chosen.to}>{chosen.link}</Link>
      </div>
    </section>
  );
}

function Day() {
  const now = timeOf(useHour());
  const { scene, text } = DAY[now];

  useEffect(() => {
    const prepare = () => TIMES.forEach(([time, hour]) => prepareScene(DAY[time].scene.name, hour));
    addEventListener('scroll', prepare, { once: true, passive: true });
    return () => removeEventListener('scroll', prepare);
  }, []);

  return (
    <section className="full-scene above-text day">
      <Scene key={scene.name} {...scene} />
      <div className="on-scene">
        <h2 className="visually-hidden">A day in the house</h2>
        {TIMES.map(([time, hour]) => (
          <div key={time}>
            <button type="button" aria-pressed={time === now} onClick={() => setHour(hour)}>
              {time}
            </button>
            {time === now && <p>{text}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function About() {
  useTitle('About');

  return (
    <>
      <Tour />
      <Day />
      <section className="invented">
        <div>
          <h2>The hotel is invented</h2>
          <p>
            La Villa is a made-up hotel, a student project by <a href="https://krrish41.github.io/">Krrish Ranjan</a>: a booking site
            with a dashboard for the manager. Rooms, prices, hours and guests are sample data.
          </p>
          <p>
            {DEMO_MODE
              ? 'This version runs without a server. Prices and free rooms follow the same rules as in the version with one, and your bookings stay in your browser.'
              : 'Bookings and feedback are stored in the MySQL database of this server.'}
          </p>
          <div className="actions">
            <a className="button" href="https://github.com/Krrish41/Hotel-La-Villa">
              Source code
            </a>
            {DEMO_MODE && <ResetDemo />}
          </div>
          <details>
            <summary>Picture credits</summary>
            <p>
              The villa doesn’t exist. Its picture by night was calculated from the one by day, with lights, stars and reflections
              added. Most of the furniture in the rooms and all fabrics, woods and tiles come from{' '}
              <a href="https://polyhaven.com">Poly Haven</a>, which gives them away under{' '}
              <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>.
            </p>
            <p>
              The photos of the spa, the gym and the pool show other places. They come from Wikimedia Commons and were made smaller. The
              spa and the pool by night were calculated from them.
            </p>
            <ul>
              {Object.values(PHOTOS).map((photo) => (
                <li key={photo.src}>
                  <a href={photo.page}>{photo.shows}</a>, by {photo.author}, <a href={photo.licenseUrl}>{photo.license}</a>
                </li>
              ))}
            </ul>
          </details>
        </div>
        <FiveLights />
      </section>
    </>
  );
}
