import { useEffect, useRef, useState } from 'react';
import { addDays, formatDate } from '../../backend/dates.js';
import { formatDay, formatMonth } from '../format.js';

const WEEKDAYS = [['Mo', 'Monday'], ['Tu', 'Tuesday'], ['We', 'Wednesday'], ['Th', 'Thursday'], ['Fr', 'Friday'], ['Sa', 'Saturday'], ['Su', 'Sunday']];
const at = (date) => new Date(`${date}T12:00:00`);
export const shift = (date, days) => formatDate(addDays(at(date), days));

const monthOf = (date) => date.slice(0, 7);
function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  return formatDate(new Date(y, m - 1 + n, 1, 12)).slice(0, 7);
}
const lastDay = (month) => Number(shift(`${addMonths(month, 1)}-01`, -1).slice(8));
const daysOf = (month) => Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
// The same day in another month, or its last day if it is shorter.
const moveMonth = (date, n) => {
  const month = addMonths(monthOf(date), n);
  return `${month}-${String(Math.min(Number(date.slice(8)), lastDay(month))).padStart(2, '0')}`;
};

const KEYS = {
  ArrowLeft: (d) => shift(d, -1),
  ArrowRight: (d) => shift(d, 1),
  ArrowUp: (d) => shift(d, -7),
  ArrowDown: (d) => shift(d, 7),
  Home: (d) => shift(d, -((at(d).getDay() + 6) % 7)),
  End: (d) => shift(d, 6 - ((at(d).getDay() + 6) % 7)),
  PageUp: (d) => moveMonth(d, -1),
  PageDown: (d) => moveMonth(d, 1),
};

function Month({ month, describe, onPick, onPoint, focused, today }) {
  const days = daysOf(month);
  const cells = [...Array((at(days[0]).getDay() + 6) % 7).fill(null), ...days];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <table className="month" aria-label={formatMonth(month)}>
      <caption>{formatMonth(month)}</caption>
      <thead>
        <tr>
          {WEEKDAYS.map(([short, long]) => (
            <th key={short} scope="col" abbr={long}>
              {short}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week.find(Boolean)}>
            {week.map((date, i) => {
              if (!date) return <td key={i} />;
              const { label, note, second, className, disabled, chosen } = describe(date);
              return (
                <td key={date} className={className}>
                  <button
                    type="button"
                    data-date={date}
                    tabIndex={date === focused ? 0 : -1}
                    aria-disabled={disabled || undefined}
                    aria-pressed={chosen}
                    aria-current={date === today ? 'date' : undefined}
                    aria-label={[formatDay(date), label].filter(Boolean).join(', ')}
                    onClick={() => !disabled && onPick(date)}
                    onPointerEnter={() => onPoint?.(date)}
                  >
                    <b>{Number(date.slice(8))}</b>
                    {note && <span>{note}</span>}
                    {second && <span>{second}</span>}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// One or two months. Arrows move by days and weeks, Page up and Page down by months, Home and End inside the week.
// `describe(date)` says how a day looks and whether it can be picked.
export default function Calendar({ start, months = 1, earliest, describe, onPick, onPoint, onMonths }) {
  const today = formatDate(new Date());
  const [first, setFirst] = useState(monthOf(start ?? today));
  const [focused, setFocused] = useState(start ?? today);
  const box = useRef(null);
  const moved = useRef(false);

  useEffect(() => {
    onMonths?.(`${first}-01`, `${addMonths(first, months)}-01`);
  }, [first, months, onMonths]);

  useEffect(() => {
    if (moved.current) box.current.querySelector(`[data-date="${focused}"]`)?.focus();
    moved.current = false;
  }, [focused, first]);

  const show = (month) => {
    setFirst(month);
    setFocused(earliest && `${month}-01` < earliest ? earliest : `${month}-01`);
  };
  const press = (event) => {
    const move = KEYS[event.key];
    if (!move || !event.target.dataset.date) return;
    event.preventDefault();
    let next = move(event.target.dataset.date);
    if (earliest && next < earliest) next = earliest;
    moved.current = true;
    setFocused(next);
    if (monthOf(next) < first) setFirst(monthOf(next));
    if (monthOf(next) > addMonths(first, months - 1)) setFirst(addMonths(monthOf(next), 1 - months));
  };

  const canGoBack = !earliest || first > monthOf(earliest);
  return (
    <div className="calendar" ref={box} onKeyDown={press}>
      <button type="button" className="turn back" aria-label="Previous month" disabled={!canGoBack} onClick={() => show(addMonths(first, -1))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <div className="months">
        {Array.from({ length: months }, (_, i) => (
          <Month key={i} month={addMonths(first, i)} {...{ describe, onPick, onPoint, focused, today }} />
        ))}
      </div>
      <button type="button" className="turn on" aria-label="Next month" onClick={() => show(addMonths(first, 1))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </div>
  );
}
