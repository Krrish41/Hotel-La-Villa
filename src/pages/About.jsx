import { DEMO_MODE } from '../api.js';
import { PHOTOS } from '../content.js';
import { useTitle } from '../useTitle.js';

export default function About() {
  useTitle('About');

  return (
    <div className="page">
      <h1>About this site</h1>
      <p>
        Hotel La Villa is a made-up hotel for a student project: a booking site with a dashboard for the manager. The rooms,
        prices, opening hours and guests are sample data.
      </p>
      <p>
        {DEMO_MODE
          ? 'This version runs without a server. It uses the same rules for prices and free rooms as the real one, but keeps everything in your browser. Other visitors don’t see your bookings.'
          : 'Bookings and feedback are stored in the MySQL database of this server.'}
      </p>

      <h2>Photo credits</h2>
      <p>
        The photos show other places. They come from Wikimedia Commons and were made smaller. The one on the start page is also
        used, cropped, as the preview picture of links.
      </p>
      <ul className="credits">
        {Object.values(PHOTOS).map((photo) => (
          <li key={photo.src}>
            <a href={photo.page}>{photo.shows}</a>, by {photo.author}, <a href={photo.licenseUrl}>{photo.license}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
