import { Link } from 'react-router-dom';
import { useTitle } from '../useTitle.js';

export default function NotFound() {
  useTitle('Page not found');

  return (
    <div className="page narrow">
      <h1>This page doesn’t exist</h1>
      <p>
        The address may be mistyped. <Link to="/booking">See all rooms</Link> or go to the <Link to="/">start page</Link>.
      </p>
    </div>
  );
}
