import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

const PAGES = [
  ['/booking', 'Rooms'],
  ['/dining', 'Dining'],
  ['/spa', 'Spa'],
  ['/gym', 'Gym'],
  ['/swimming', 'Pool'],
  ['/feedback', 'Feedback'],
  ['/aboutus', 'About'],
  ['/dashboard', 'Manager'],
];

export default function Header() {
  const [isOpen, setIsOpen] = useState(false); // only matters on small screens
  return (
    <header className="site-header">
      <Link to="/" className="wordmark">
        Hotel La Villa
      </Link>
      <button type="button" className="menu-button" aria-expanded={isOpen} aria-controls="pages" onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? 'Close' : 'Menu'}
      </button>
      <nav id="pages" aria-label="Pages" className={isOpen ? 'open' : undefined}>
        {PAGES.map(([to, label]) => (
          <NavLink key={to} to={to}>
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
