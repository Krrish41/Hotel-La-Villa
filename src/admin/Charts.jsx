import { useId, useState } from 'react';

const ROUND_STEPS = [1, 2, 5, 10, 20, 25, 50, 100];

// Columns for one or two series. Pointing at a day, or the arrow keys, show its numbers above the picture.
// The same numbers stand in a table for everybody who can't see the picture. `isPast` is for rows that end with today: then
// the last column is the one shown first.
export default function Columns({ title, rows, series, format = String, note, isPast }) {
  const [active, setActive] = useState(isPast ? rows.length - 1 : 0);
  const id = useId();
  const highest = Math.max(1, ...rows.flatMap((row) => series.map((s) => row[s.key])));
  const power = 10 ** Math.max(0, Math.floor(Math.log10(highest)) - 1);
  const step = (ROUND_STEPS.find((s) => s * power * 4 >= highest) ?? 100) * power;
  const top = Math.ceil(highest / step) * step;
  const lines = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const row = rows[Math.min(active, rows.length - 1)];

  const press = (event) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setActive(Math.min(rows.length - 1, Math.max(0, active + move)));
  };

  return (
    <section className="chart" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <p className="reading" aria-live="polite">
        <strong>{row.label}</strong>
        {series.map((s) => (
          <span key={s.key} className={series.length > 1 ? s.color : undefined}>
            {s.name} <b>{format(row[s.key])}</b>
          </span>
        ))}
      </p>
      <div className="plot" tabIndex={0} role="group" aria-label={`${title}: the arrow keys move from column to column`} onKeyDown={press}>
        <ol className="lines" aria-hidden="true">
          {lines.map((value) => (
            <li key={value} style={{ bottom: `${(value / top) * 100}%` }}>
              {format(value)}
            </li>
          ))}
        </ol>
        <ol className="days" aria-hidden="true">
          {rows.map((r, i) => (
            <li key={r.key} className={i === active ? 'active' : undefined} onPointerEnter={() => setActive(i)} onClick={() => setActive(i)}>
              <span>
                {series.map((s) => (
                  <i key={s.key} className={s.color} style={{ height: `${(r[s.key] / top) * 100}%` }} />
                ))}
              </span>
              <small>{r.short}</small>
            </li>
          ))}
        </ol>
      </div>
      <div className="visually-hidden">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                {series.map((s) => (
                  <td key={s.key}>{format(r[s.key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p>{note}</p>}
    </section>
  );
}
