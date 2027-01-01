import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import HourSlider from '../villa/HourSlider.jsx';

const PAGES = [
  ['/booking', 'Rooms'],
  ['/dining', 'Breakfast'],
  ['/spa', 'Spa'],
  ['/gym', 'Gym'],
  ['/swimming', 'Pool'],
  ['/feedback', 'Feedback'],
  ['/aboutus', 'About'],
  ['/dashboard', 'Manager'],
];

// Stays at the top of the window on every page. `overSky`: on the start page it is clear until the page moves.
export default function Header({ overSky }) {
  const [isOpen, setIsOpen] = useState(false); // only matters on small screens
  const [isAtTop, setIsAtTop] = useState(true);

  useEffect(() => {
    const look = () => setIsAtTop(scrollY < 24);
    look();
    addEventListener('scroll', look, { passive: true });
    return () => removeEventListener('scroll', look);
  }, []);

  return (
    <header className={overSky && isAtTop && !isOpen ? 'site-header clear' : 'site-header'}>
      <Link to="/" className="wordmark">
        <span>Hotel </span>La Villa
      </Link>
      <HourSlider />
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
