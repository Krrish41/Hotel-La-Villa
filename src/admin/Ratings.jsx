import { useApi } from '../api.js';
import { count, formatDay } from '../format.js';
import { useTitle } from '../useTitle.js';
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
              <p>
                Average of {count(rows.length, 'guest')}, out of 5: amenities <strong>{average(rows, 'amenities_rating')}</strong>, staff
                and service <strong>{average(rows, 'hospitality_rating')}</strong>
              </p>
              <table className="stack">
                <thead>
                  <tr>
                    <th scope="col">Guest</th>
                    <th scope="col">Date</th>
                    <th scope="col">Amenities</th>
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
                      <td data-label="Amenities">{r.amenities_rating} of 5</td>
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
