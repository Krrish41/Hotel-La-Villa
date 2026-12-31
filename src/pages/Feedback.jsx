import { useState } from 'react';
import { request } from '../api.js';
import Photo from '../components/Photo.jsx';
import { PHOTOS } from '../content.js';
import { useTitle } from '../useTitle.js';

const WORDS = ['Bad', 'Poor', 'Fair', 'Good', 'Very good'];

function Rating({ name, legend }) {
  return (
    <fieldset className="rating">
      <legend>{legend}</legend>
      {WORDS.map((word, i) => (
        <label key={word}>
          <input type="radio" name={name} value={i + 1} required />
          {i + 1} <span>{word}</span>
        </label>
      ))}
    </fieldset>
  );
}

export default function Feedback() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  useTitle('Feedback');

  const send = async (event) => {
    event.preventDefault();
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

  return (
    <div className="split">
      <div className="split-photo">
        <Photo photo={PHOTOS.courtyard} />
        <h1 className="display">{sent ? 'Thank you' : 'How was your stay?'}</h1>
      </div>
      {sent ? (
        <div className="split-text">
          <p role="status">Your feedback is saved. The manager sees it on the Ratings page.</p>
          <button type="button" className="button quiet" onClick={() => setSent(false)}>
            Write another one
          </button>
        </div>
      ) : (
        <form className="split-text" onSubmit={send}>
          <label>
            Name
            <input name="name" required maxLength={120} autoComplete="name" />
          </label>
          <label>
            Email
            <input name="email" type="email" required maxLength={255} autoComplete="email" />
          </label>
          <Rating name="amenitiesRating" legend="Spa, gym, breakfast and transfer" />
          <Rating name="hospitalityRating" legend="Staff and service" />
          <label>
            Comment (optional)
            <textarea name="comments" rows={4} maxLength={2000} />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button">Send feedback</button>
        </form>
      )}
    </div>
  );
}
