import { useRef, useState } from 'react';
import { FIRST_HOUR, LAST_HOUR, TIMES, clock, hourAt, lightOf, placeOf, setHour, timeOf, useHour } from './hour.js';

const KEY = 'villa-sun-moved';

function wasMoved() {
  try {
    return localStorage.getItem(KEY) === 'yes';
  } catch {
    return false; // blocked storage
  }
}

// The way of the sun across the sky, at night of the moon, with the four times of the day on it. Pulling the sun or
// choosing a time changes the light on every page. Until somebody has done that once, the sun shows by itself that it
// can be moved. `inWindow` is the small one: a window of the house with the same way in it.
export default function Sun({ inWindow = false }) {
  const hour = useHour();
  const way = useRef(null);
  const grip = useRef(0);
  const [isHeld, setIsHeld] = useState(false);
  const [isKnown, setIsKnown] = useState(wasMoved);
  const place = placeOf(hour);
  const name = lightOf(hour) === 'night' ? 'moon' : 'sun';

  const move = (next) => {
    setHour(next);
    if (isKnown) return;
    setIsKnown(true);
    try {
      localStorage.setItem(KEY, 'yes');
    } catch {
      // Then the sun explains itself again on the next visit.
    }
  };
  const take = (event) => {
    if (event.button) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = event.clientX - left - width / 2;
    setIsHeld(true);
  };
  const pull = (event) => {
    if (!isHeld) return;
    const { left, width } = way.current.getBoundingClientRect();
    move(hourAt((event.clientX - grip.current - left) / width));
  };
  const letGo = () => setIsHeld(false);

  const classes = ['sun', inWindow ? 'in-window' : 'in-sky', isHeld && 'held', !isKnown && 'new', place > 0.5 && 'late'];
  const path = (
    <div className={classes.filter(Boolean).join(' ')} ref={way} style={{ '--place': place }}>
      <i className="glow" aria-hidden="true" />
      {TIMES.map(([time, h]) => (
        <button key={time} type="button" aria-pressed={time === timeOf(hour)} style={{ '--place': placeOf(h) }} onClick={() => move(h)}>
          <span>{time}</span>
        </button>
      ))}
      <label className="handle" onPointerDown={take} onPointerMove={pull} onPointerUp={letGo} onPointerCancel={letGo}>
        <span className="visually-hidden">{inWindow ? 'Time of day, seen through the window' : 'Time of day at the villa'}</span>
        <i aria-hidden="true" />
        <input
          type="range"
          min={FIRST_HOUR}
          max={LAST_HOUR}
          step="any"
          value={hour}
          aria-valuetext={`${timeOf(hour)}, ${clock(hour)}`}
          onKeyDown={(event) => {
            const step = { ArrowLeft: -0.5, ArrowDown: -0.5, ArrowRight: 0.5, ArrowUp: 0.5 }[event.key];
            if (!step) return;
            event.preventDefault();
            move(hour + step);
          }}
          onChange={(event) => move(Number(event.target.value))}
        />
        {!inWindow && !isKnown && (place < 0.15 || place > 0.85) && <b aria-hidden="true">Drag the {name}</b>}
      </label>
    </div>
  );
  if (!inWindow) return path;
  return (
    <div className="hour-window">
      {path}
      <p>
        {timeOf(hour)}, {clock(hour)}
      </p>
    </div>
  );
}
