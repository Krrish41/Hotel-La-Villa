import { useApi } from '../api.js';
import { formatDay } from '../format.js';
import { useTitle } from '../useTitle.js';
import { RatingsDonut, countStars } from './Donut.jsx';
import Loaded from './Loaded.jsx';

const average = (rows, key) => (rows.reduce((sum, r) => sum + r[key], 0) / rows.length).toFixed(1);

export default function Ratings() {
  const result = useApi('/api/admin/feedback');
  useTitle('Ratings');

  return (
    <>
      <h1>Ratings</h1>
      <Loaded result={result}>
        {(rows) =>
          rows.length === 0 ? (
            <p>No feedback yet. It appears here when a guest fills in the feedback form.</p>
          ) : (
            <>
              <RatingsDonut given={countStars(rows)} />
              <p>
                On average, guests give the extras <strong>{average(rows, 'amenities_rating')}</strong> and the service{' '}
                <strong>{average(rows, 'hospitality_rating')}</strong> of 5 stars.
              </p>
              <table className="stack">
                <thead>
                  <tr>
                    <th scope="col">Guest</th>
                    <th scope="col">Date</th>
                    <th scope="col">Extras</th>
                    <th scope="col">Service</th>
                    <th scope="col">Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {r.name}
                        <small>{r.email}</small>
                      </td>
                      <td>{formatDay(r.submitted_at)}</td>
                      <td data-label="Extras">{r.amenities_rating} of 5</td>
                      <td data-label="Service">{r.hospitality_rating} of 5</td>
                      <td>{r.comments ?? 'No comment'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )
        }
      </Loaded>
    </>
  );
}
