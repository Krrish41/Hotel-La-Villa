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
  return (
    <header className="site-header">
      <Link to="/" className="wordmark">
        Hotel La Villa
      </Link>
      <nav aria-label="Pages">
        {PAGES.map(([to, label]) => (
          <NavLink key={to} to={to}>
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
