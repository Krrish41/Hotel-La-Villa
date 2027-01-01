import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AMENITIES } from '../../backend/pricing.js';
import { useApi } from '../api.js';
import { formatDay, formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import { ExtrasDonut } from './Donut.jsx';
import Loaded from './Loaded.jsx';
import ShowMore, { PAGE_SIZE } from './ShowMore.jsx';

function AmenityBookings({ name }) {
  const [shown, setShown] = useState(PAGE_SIZE);
  const result = useApi(`/api/admin/amenities/bookings?amenity=${encodeURIComponent(name)}`);
  return (
    <section className="amenity-bookings">
      <h2>Bookings with {name}</h2>
      <Loaded result={result}>
        {(bookings) =>
          bookings.length === 0 ? (
            <p>No booking includes this yet.</p>
          ) : (
            <>
              <table className="stack">
                <thead>
                  <tr>
                    <th scope="col">Guest</th>
                    <th scope="col">Booked on</th>
                    <th scope="col">Stay</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.slice(0, shown).map((b) => (
                    <tr key={b.id}>
                      <td>{b.customer_name}</td>
                      <td data-label="Booked on">{formatDay(b.booking_date)}</td>
                      <td>
                        {formatDay(b.check_in_date)} to {formatDay(b.check_out_date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ShowMore shown={shown} total={bookings.length} onShow={setShown} />
            </>
          )
        }
      </Loaded>
    </section>
  );
}

export default function AmenityIncome() {
  const [searchParams, setSearchParams] = useSearchParams();
  const chosen = AMENITIES.find((a) => a.name === searchParams.get('show'));
  const result = useApi('/api/admin/amenities/stats');
  useTitle('Extras');

  return (
    <>
      <h1>Extras</h1>
      <Loaded result={result}>
        {({ total, breakdown }) => (
          <div className="extras">
            <ExtrasDonut sold={Object.fromEntries(AMENITIES.map(({ name, price }) => [name, breakdown[name] / price]))} />
            <table>
              <thead>
                <tr>
                  <th scope="col">Extra</th>
                  <th scope="col" className="number">Price per stay</th>
                  <th scope="col" className="number">Sold</th>
                  <th scope="col" className="number">Income</th>
                </tr>
              </thead>
              <tbody>
                {AMENITIES.map(({ name, price }) => (
                  <tr key={name}>
                    <td>
                      <button type="button" className="link" aria-pressed={name === chosen?.name} onClick={() => setSearchParams({ show: name })}>
                        {name}
                      </button>
                    </td>
                    <td className="number">{formatMoney(price)}</td>
                    <td className="number">{breakdown[name] / price}</td>
                    <td className="number">{formatMoney(breakdown[name])}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={3}>
                    All bookings so far
                  </th>
                  <td className="number">{formatMoney(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Loaded>
      {chosen ? <AmenityBookings key={chosen.name} name={chosen.name} /> : <p>Choose an extra to see who booked it.</p>}
    </>
  );
}
