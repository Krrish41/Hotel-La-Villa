import { Link } from 'react-router-dom';
import { ROOM_CAPACITY } from '../../backend/pricing.js';
import { DEMO_MODE, useApi } from '../api.js';
import { count, formatDay, formatMoney, formatMonth } from '../format.js';
import { useTitle } from '../useTitle.js';
import Loaded from './Loaded.jsx';

const REFRESH_MS = 10000;
const ALL_ROOMS = Object.values(ROOM_CAPACITY).reduce((a, b) => a + b, 0);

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

function RoomsTonight({ byType, roomsAvailable, staffAvailable }) {
  return (
    <section>
      <h2>Rooms tonight</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Room</th>
            <th scope="col" className="number">Taken</th>
            <th scope="col" className="number">Free</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(ROOM_CAPACITY).map(([type, rooms]) => (
            <tr key={type}>
              <td>{type}</td>
              <td className="number">{rooms - byType[type]}</td>
              <td className="number">{byType[type]}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">All rooms</th>
            <td className="number">{ALL_ROOMS - roomsAvailable}</td>
            <td className="number">{roomsAvailable}</td>
          </tr>
        </tfoot>
      </table>
      <p>{staffAvailable} of 200 staff are not assigned to a room. Two are planned for each room taken.</p>
    </section>
  );
}

// A table whose middle column is a bar, so every value can be read without the picture.
function Bars({ title, rows, highest = Math.max(...rows.map((r) => r.value), 1), children }) {
  return (
    <section>
      <h2>{title}</h2>
      <table className="bars">
        <tbody>
          {rows.map(({ label, value, text }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className="bar" aria-hidden="true">
                <span style={{ width: `${(value / highest) * 100}%` }} />
              </td>
              <td className="number">{text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{children}</p>
    </section>
  );
}

const moneyRows = (rows, label) => rows.map((r) => ({ label: label(r), value: r.total, text: formatMoney(r.total) }));

function SampleNote({ bookings }) {
  return (
    <p className="muted">
      {count(bookings, 'booking')} here {bookings === 1 ? 'is' : 'are'} sample data.
      {!DEMO_MODE && (
        <>
          {' '}
          <code>npm run sample-data</code> puts it back, as the README describes.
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
        {({ today, arriving, leaving, availability, weekly, days, months, nights, sampleBookings }) => (
          <>
            {sampleBookings > 0 && <SampleNote bookings={sampleBookings} />}
            <div className="columns">
              <GuestList title="Arriving" guests={arriving} filter={`checkIn=${today}`} linkText="See who arrives" empty="Nobody arrives today." />
              <GuestList title="Leaving" guests={leaving} filter={`checkOut=${today}`} linkText="See who leaves" empty="Nobody leaves today." />
              <RoomsTonight {...availability} />
              <Bars title="Income by month" rows={moneyRows(months, (m) => formatMonth(m.month))}>
                By the day of booking. This month so far: {formatMoney(months.at(-1).rooms)} for rooms and{' '}
                {formatMoney(months.at(-1).amenities)} for amenities.
              </Bars>
              <Bars
                title="Rooms taken, next 7 nights"
                highest={ALL_ROOMS}
                rows={nights.map((n) => ({ label: formatDay(n.date), value: n.taken, text: String(n.taken) }))}
              >
                A full bar means that all {ALL_ROOMS} rooms are taken.
              </Bars>
              <Bars title="Income of the last 7 days" rows={moneyRows(days, (d) => formatDay(d.date))}>
                Together <strong>{formatMoney(weekly.totalSales)}</strong>: {formatMoney(weekly.roomSales)} for rooms and{' '}
                {formatMoney(weekly.amenitiesSales)} for amenities.
              </Bars>
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}
