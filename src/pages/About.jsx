import { DEMO_MODE } from '../api.js';
import ResetDemo from '../components/ResetDemo.jsx';
import { PHOTOS } from '../content.js';
import { useTitle } from '../useTitle.js';
import FiveLights from '../villa/FiveLights.jsx';

export default function About() {
  useTitle('About');

  return (
    <div className="about">
      <section>
        <h1>About this site</h1>
        <p>
          Hotel La Villa is a made-up hotel for a student project: a booking site with a dashboard for the manager. The rooms,
          prices, opening hours and guests are sample data.
        </p>
        <p>
          {DEMO_MODE
            ? 'This version runs without a server. It uses the same rules for prices and free rooms as the version with a server, but keeps everything in your browser. Other visitors don’t see your bookings.'
            : 'Bookings and feedback are stored in the MySQL database of this server.'}
        </p>
        <div className="actions">
          {DEMO_MODE && <ResetDemo />}
          <a className="button quiet" href="https://github.com/Krrish41/Hotel-La-Villa">
            Source code
          </a>
        </div>
      </section>
      <FiveLights />
      <section>
        <h2>Picture credits</h2>
        <p>
          The villa on the start page doesn’t exist. Its picture by night was calculated from the one by day, with lights, stars
          and reflections added.
        </p>
        <p>
          The rooms, the breakfast table and the reception don’t exist either. They are built and rendered in Blender, each light
          separately, and the page adds the lights up for the hour. Most of the furniture and all fabrics, woods and tiles come
          from <a href="https://polyhaven.com">Poly Haven</a>, which gives them away under{' '}
          <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>.
        </p>
        <p>The photos of the spa, the gym and the pool show other places. They come from Wikimedia Commons and were made smaller. The spa and the pool by night were calculated from them.</p>
        <ul className="credits">
          {Object.values(PHOTOS).map((photo) => (
            <li key={photo.src}>
              <a href={photo.page}>{photo.shows}</a>, by {photo.author}, <a href={photo.licenseUrl}>{photo.license}</a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
