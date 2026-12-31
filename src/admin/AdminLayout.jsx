import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { currentAdmin, logOut } from '../api.js';

const PAGES = [
  ['/dashboard', 'Today'],
  ['/userdetails', 'Bookings'],
  ['/amenities', 'Amenities'],
  ['/roomratings', 'Ratings'],
];

export default function AdminLayout() {
  const admin = currentAdmin();
  if (!admin) return <Navigate to="/login" replace />;

  return (
    <>
      <nav className="admin-nav" aria-label="Manager pages">
        {PAGES.map(([to, label]) => (
          <NavLink key={to} to={to}>
            {label}
          </NavLink>
        ))}
        <span>{admin.email}</span>
        <button type="button" className="link" onClick={logOut}>
          Log out
        </button>
      </nav>
      <div className="page">
        <Outlet />
      </div>
    </>
  );
}
