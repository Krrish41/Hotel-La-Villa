import { FIRST_HOUR, LAST_HOUR, clock, setHour, useHour } from './hour.js';

// The sun over the villa, at night the moon. Pulling it across the sky changes the light on every page.
export default function Sun() {
  const hour = useHour();
  return (
    <label className="sun" style={{ '--share': (hour - FIRST_HOUR) / (LAST_HOUR - FIRST_HOUR) }}>
      <span className="visually-hidden">Time of day at the villa</span>
      <i aria-hidden="true" />
      <input
        type="range"
        min={FIRST_HOUR}
        max={LAST_HOUR}
        step="0.25"
        value={hour}
        aria-valuetext={clock(hour)}
        onChange={(event) => setHour(Number(event.target.value))}
      />
    </label>
  );
}
