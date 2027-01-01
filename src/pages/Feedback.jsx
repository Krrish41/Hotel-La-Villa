import { useState } from 'react';
import { request } from '../api.js';
import { EmailField, Field, Form, useProblem } from '../components/Form.jsx';
import { RECEPTION } from '../content.js';
import { useTitle } from '../useTitle.js';
import Scene from '../villa/Scene.jsx';

const WORDS = ['Bad', 'Poor', 'Fair', 'Good', 'Very good'];

// Five lanterns. The guest lights as many as the stay was worth.
function Lanterns({ name, legend }) {
  const [value, setValue] = useState(0);
  const { attributes, message } = useProblem(name);
  return (
    <fieldset className="lanterns" role="radiogroup" {...attributes}>
      <legend>{legend}</legend>
      <div>
        {WORDS.map((word, i) => (
          <label key={word} className={i < value ? 'lit' : undefined}>
            <input
              type="radio"
              name={name}
              value={i + 1}
              required
              data-missing="Light one to five lanterns."
              onChange={() => setValue(i + 1)}
            />
            <span className="visually-hidden">
              {i + 1}, {word}
            </span>
            <svg viewBox="0 0 40 52" aria-hidden="true">
              <path className="glass" d="M13 14h14l6 12-6 16H13L7 26z" />
              <path className="frame" d="M20 1v7M15 8h10l3 6H12zM13 14L7 26l6 16M27 14l6 12-6 16M20 14v28M12 42h16v5H12z" />
            </svg>
          </label>
        ))}
        <output aria-hidden="true">{WORDS[value - 1] ?? 'Light the lanterns'}</output>
      </div>
      {message}
    </fieldset>
  );
}

export default function Feedback() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  useTitle('Feedback');

  const send = async (event) => {
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    try {
      await request('/api/feedback', {
        method: 'POST',
        body: { ...form, amenitiesRating: Number(form.amenitiesRating), hospitalityRating: Number(form.hospitalityRating) },
      });
      setSent(true);
    } catch (e) {
      setError(e.message);
    }
  };

  // The guest book lies open on the desk of the reception.
  return (
    <div className="full-scene">
      <Scene {...RECEPTION} eager />
      {sent ? (
        <div className="guest-book closed">
          <div>
            <h1>Thank you</h1>
            <p role="status">Your feedback is saved. The manager sees it on the Ratings page.</p>
            <button type="button" className="button quiet" onClick={() => setSent(false)}>
              Send more feedback
            </button>
          </div>
        </div>
      ) : (
        <Form className="guest-book" onSubmit={send}>
          <div>
            <h1>How was your stay?</h1>
            <Lanterns name="amenitiesRating" legend="Spa, gym, breakfast and transfer" />
            <Lanterns name="hospitalityRating" legend="Staff and service" />
          </div>
          <div>
            <Field label="Name" name="name" maxLength={120} autoComplete="name" missing="Enter your name." />
            <EmailField autoComplete="email" missing="Enter your email." />
            <label>
              Comment (optional)
              <textarea name="comments" rows={3} maxLength={2000} />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="button">Send feedback</button>
          </div>
        </Form>
      )}
    </div>
  );
}
