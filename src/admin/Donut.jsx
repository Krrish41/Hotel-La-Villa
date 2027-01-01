import { useId, useState } from 'react';
import { AMENITIES, ROOM_CAPACITY } from '../../backend/pricing.js';
import { count } from '../format.js';

const GAP = 0.9; // percent of the ring between two parts
const number = (n) => n.toLocaleString('en-IN');

// What something is made of, as a ring. The list beside it has every number, so nothing has to be pointed at. Pointing at a
// part, or tapping it, puts its share into the middle.
export default function Donut({ title, parts, middle, empty, note }) {
  const [active, setActive] = useState(null);
  const id = useId();
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const percent = (value) => `${Math.round((value / total) * 100)} %`;
  const chosen = parts.find((part) => part.name === active && part.value > 0);
  const many = parts.filter((part) => part.value > 0).length > 1;
  const point = (name) => ({
    onPointerEnter: () => setActive(name),
    onPointerLeave: (event) => event.pointerType === 'mouse' && setActive(null),
    onClick: () => setActive(name),
  });

  let start = 0;
  const arcs = parts.map((part) => {
    const share = total ? (part.value / total) * 100 : 0;
    const arc = { ...part, start, length: Math.max(0, share - (many ? GAP : 0)) };
    start += share;
    return arc;
  });

  return (
    <section className="donut" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {total === 0 ? (
        <p>{empty}</p>
      ) : (
        <div>
          <div className="ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <g transform="rotate(-90 60 60)">
                {arcs.map((arc) => (
                  <circle
                    key={arc.name}
                    className={chosen && chosen.name !== arc.name ? 'other' : undefined}
                    cx="60"
                    cy="60"
                    r="48"
                    pathLength="100"
                    stroke={arc.color}
                    strokeDasharray={`${arc.length} 100`}
                    strokeDashoffset={-arc.start}
                    {...point(arc.name)}
                  />
                ))}
              </g>
            </svg>
            <p aria-hidden="true">
              <b>{chosen ? percent(chosen.value) : middle[0]}</b>
              {chosen ? chosen.name : middle[1]}
            </p>
          </div>
          <table>
            <caption className="visually-hidden">
              {title}: {middle.join(' ')}
            </caption>
            <tbody>
              {parts.map((part) => (
                <tr key={part.name} className={chosen?.name === part.name ? 'active' : undefined} {...point(part.name)}>
                  <th scope="row">
                    <i style={{ background: part.color }} />
                    {part.name}
                  </th>
                  <td>{number(part.value)}</td>
                  <td>{percent(part.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {note && total > 0 && <p>{note}</p>}
    </section>
  );
}

const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

// `sold` holds how often each extra was booked, by its name.
export function ExtrasDonut({ sold, bookings }) {
  return (
    <Donut
      title="Extras in bookings"
      parts={AMENITIES.map(({ name }, i) => ({ name, value: sold[name], color: `var(--part-${i + 1})` }))}
      middle={[number(sum(sold)), 'extras sold']}
      empty="No booking has an extra yet."
      note={bookings && `In ${count(bookings, 'booking')}. One booking can have several extras.`}
    />
  );
}

// Each size of room in the colour of its walls
export function NightsDonut({ nights }) {
  return (
    <Donut
      title="Nights by room type"
      parts={Object.keys(ROOM_CAPACITY).map((name, i) => ({ name, value: nights[name], color: `var(--part-${i + 1})` }))}
      middle={[number(sum(nights)), 'nights booked']}
      empty="No nights are booked yet."
      note="All bookings so far, by the nights of their stay."
    />
  );
}

// `given` holds how often each number of stars was given. The stars are an order, so they are steps of one colour.
export function RatingsDonut({ given }) {
  const all = sum(given);
  const average = Object.entries(given).reduce((total, [stars, n]) => total + stars * n, 0) / all;
  return (
    <Donut
      title="Ratings by guests"
      parts={[5, 4, 3, 2, 1].map((stars) => ({ name: count(stars, 'star'), value: given[stars], color: `var(--star-${stars})` }))}
      middle={[average.toFixed(1), 'of 5 stars']}
      empty="No guest has rated the stay yet."
      note={`From ${count(all / 2, 'guest')}. Each one rates the extras and the service.`}
    />
  );
}

export const countStars = (rows) =>
  Object.fromEntries([1, 2, 3, 4, 5].map((stars) => [stars, rows.flatMap((r) => [r.amenities_rating, r.hospitality_rating]).filter((n) => n === stars).length]));
