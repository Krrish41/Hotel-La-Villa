import { ROOM_CAPACITY } from '../../backend/pricing.js';

const FLOORS = 5;

// Spreads the taken rooms over the wing: which window is lit, and as which one.
// 23 shares no factor with the room counts, so no window comes twice.
function litWindows(rooms, taken) {
  return new Map(Array.from({ length: taken }, (_, i) => [(i * 23) % rooms, i]));
}

function Wing({ type, rooms, taken }) {
  const lit = litWindows(rooms, taken);
  return (
    <li style={{ '--columns': rooms / FLOORS }}>
      <div className="windows" aria-hidden="true">
        {Array.from({ length: rooms }, (_, i) => (
          <span key={i} className={lit.has(i) ? 'lit' : undefined} style={{ '--order': lit.get(i) }} />
        ))}
      </div>
      <p>
        <strong>{type}</strong>
        <span>
          {taken} of {rooms} taken
        </span>
      </p>
    </li>
  );
}

// The hotel at night: one window per room, and light where a guest sleeps.
export default function HouseTonight({ byType, roomsAvailable, staffAvailable }) {
  const all = Object.values(ROOM_CAPACITY).reduce((a, b) => a + b, 0);
  return (
    <section className="house">
      <h2>
        <span className="display">{all - roomsAvailable}</span> of {all} rooms are taken tonight
      </h2>
      <ul>
        {Object.entries(ROOM_CAPACITY).map(([type, rooms]) => (
          <Wing key={type} type={type} rooms={rooms} taken={rooms - byType[type]} />
        ))}
      </ul>
      <p>
        Every window is a room, and the lit ones are taken. {staffAvailable} of 200 staff are not assigned to a room. Two are
        planned for each room taken.
      </p>
    </section>
  );
}
