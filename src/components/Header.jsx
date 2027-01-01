import { useLayoutEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

const PAGES = [
  ['/booking', 'Rooms'],
  ['/dining', 'Breakfast'],
  ['/spa', 'Spa'],
  ['/gym', 'Gym'],
  ['/swimming', 'Pool'],
  ['/your-booking', 'Your booking'],
  ['/feedback', 'Feedback'],
  ['/aboutus', 'About'],
  ['/dashboard', 'Manager'],
];

const PICTURES = '.arrival, .walk, .places, .tour, .full-scene, .room-behind';
const HEIGHT = 64; // --bar in styles.css
const NUDGE = 4; // pixels a finger may tremble

const isOverPicture = () =>
  [...document.querySelectorAll(PICTURES)].some((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top <= 1 && bottom >= HEIGHT / 2;
  });

// Scrolls away with the page and comes back as soon as somebody scrolls up, then on the ground of the page. So nothing
// shines through it. Only at the top of a page that begins with a picture it is clear.
export default function Header() {
  const [isOpen, setIsOpen] = useState(false); // only matters on small screens
  const [isClear, setIsClear] = useState(false);
  const [place, setPlace] = useState('on-page'); // then 'back' and 'gone', both fixed to the window

  useLayoutEffect(() => {
    let last = scrollY;
    const look = () => {
      const isOver = isOverPicture();
      const way = scrollY - last;
      setIsClear(isOver);
      if (scrollY <= 0) setPlace('on-page');
      else if (way <= -NUDGE) setPlace('back');
      else if (way >= NUDGE) setPlace((old) => (old === 'on-page' ? old : 'gone'));
      if (scrollY <= 0 || Math.abs(way) >= NUDGE) last = scrollY;
      // The bar of a phone's browser above the page
      document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue(isOver ? '--night' : '--page');
    };
    look();
    addEventListener('scroll', look, { passive: true });
    addEventListener('resize', look);
    return () => {
      removeEventListener('scroll', look);
      removeEventListener('resize', look);
    };
  }, []);

  return (
    <header className={['site-header', place !== 'on-page' && (isOpen ? 'back' : place), place === 'on-page' && isClear && !isOpen && 'clear'].filter(Boolean).join(' ')}>
      <Link to="/" className="wordmark">
        <span>Hotel </span>La Villa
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
