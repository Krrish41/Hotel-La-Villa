import { FIRST_HOUR, LAST_HOUR, clock, setHour, useHour } from './hour.js';

// The sun above a line: dragging it changes the light on every page.
export default function HourSlider() {
  const hour = useHour();
  const share = (hour - FIRST_HOUR) / (LAST_HOUR - FIRST_HOUR);
  return (
    <label className="hour" style={{ '--share': share }}>
      <span className="visually-hidden">Time of day at the villa</span>
      <b aria-hidden="true">{clock(hour)}</b>
      <span className="sky">
        <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 23 Q50 -19 100 23" />
        </svg>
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
      </span>
    </label>
  );
}
