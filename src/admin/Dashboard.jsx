import { Link } from 'react-router-dom';
import { ROOM_CAPACITY } from '../../backend/pricing.js';
import { DEMO_MODE, useApi } from '../api.js';
import { count, formatDay, formatMoney, formatMonth } from '../format.js';
import { useTitle } from '../useTitle.js';
import Columns from './Charts.jsx';
import { ExtrasDonut, NightsDonut, RatingsDonut } from './Donut.jsx';
import HouseTonight from './HouseTonight.jsx';
import Loaded from './Loaded.jsx';

const REFRESH_MS = 10000;
const ALL_ROOMS = Object.values(ROOM_CAPACITY).reduce((a, b) => a + b, 0);

const INCOME = [{ key: 'rooms', name: 'Rooms', color: 'first' }, { key: 'amenities', name: 'Extras', color: 'second' }];
const byDay = (rows) => rows.map((r) => ({ ...r, key: r.date, label: formatDay(r.date), short: String(Number(r.date.slice(8))) }));

function GuestList({ title, guests, filter, linkText, empty }) {
  return (
    <section>
      <h2>
        {title} ({guests.length})
      </h2>
      {guests.length === 0 && <p>{empty}</p>}
      <ul className="plain-list">
        {guests.slice(0, 5).map((g) => (
          <li key={g.id}>
            <span>{g.customer_name}</span>
            <span>{g.room_type}</span>
          </li>
        ))}
      </ul>
      {guests.length > 0 && <Link to={`/userdetails?${filter}`}>{linkText}</Link>}
    </section>
  );
}

function SampleNote({ bookings }) {
  return (
    <p className="muted">
      {count(bookings, 'booking')} here {bookings === 1 ? 'is' : 'are'} sample data.
      {!DEMO_MODE && (
        <>
          {' '}
          <code>npm run sample-data</code> puts the sample data back, as the README describes.
        </>
      )}
    </p>
  );
}

export default function Dashboard() {
  const stats = useApi('/api/admin/stats', REFRESH_MS);
  useTitle('Today');

  return (
    <>
      <h1>Today{stats.data && `, ${formatDay(stats.data.today)}`}</h1>
      <Loaded result={stats}>
        {({ today, arriving, leaving, availability, weekly, days, months, nights, shares, sampleBookings }) => (
          <>
            {sampleBookings > 0 && <SampleNote bookings={sampleBookings} />}
            <HouseTonight staffAvailable={availability.staffAvailable} refreshMs={REFRESH_MS} />
            <div className="donuts">
              <NightsDonut nights={shares.nights} />
              <ExtrasDonut sold={shares.extras} bookings={shares.bookings} />
              <RatingsDonut given={shares.ratings} />
            </div>
            <div className="columns">
              <GuestList
                title="Arriving"
                guests={arriving}
                filter={`checkIn=${today}`}
                linkText="See who arrives"
                empty="Nobody arrives today."
              />
              <GuestList
                title="Leaving"
                guests={leaving}
                filter={`checkOut=${today}`}
                linkText="See who leaves"
                empty="Nobody leaves today."
              />
              <Columns
                title="Arrivals and departures, next 14 days"
                rows={byDay(nights)}
                series={[{ key: 'arriving', name: 'Arriving', color: 'first' }, { key: 'leaving', name: 'Leaving', color: 'second' }]}
              />
              <Columns
                title="Rooms taken, next 14 nights"
                rows={byDay(nights)}
                series={[{ key: 'taken', name: 'Taken', color: 'first' }]}
                note={`The hotel has ${ALL_ROOMS} rooms.`}
              />
              <Columns
                title="Income of the last 7 days"
                isPast
                rows={byDay(days)}
                series={INCOME}
                format={formatMoney}
                note={`${formatMoney(weekly.totalSales)} in total, by the day of booking.`}
              />
              <Columns
                title="Income by month"
                isPast
                rows={months.map((m) => ({ ...m, key: m.month, label: formatMonth(m.month), short: formatMonth(m.month).slice(0, 3) }))}
                series={INCOME}
                format={formatMoney}
                note="By the day of booking. This month is not over yet."
              />
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}
