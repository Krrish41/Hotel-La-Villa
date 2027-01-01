import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import AdminLayout from './admin/AdminLayout.jsx';
import AmenityIncome from './admin/AmenityIncome.jsx';
import Bookings from './admin/Bookings.jsx';
import Dashboard from './admin/Dashboard.jsx';
import Ratings from './admin/Ratings.jsx';
import Header from './components/Header.jsx';
import About from './pages/About.jsx';
import Amenity from './pages/Amenity.jsx';
import Booking from './pages/Booking.jsx';
import Feedback from './pages/Feedback.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Room from './pages/Room.jsx';
import FindBooking from './pages/YourBooking.jsx';

function Site() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <Header key={pathname} />
      <main>
        <Outlet />
      </main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Site />}>
        <Route index element={<Home />} />
        <Route path="booking" element={<Booking />} />
        <Route path="rooms/:slug" element={<Room />} />
        {/* The same component, so that the room stays on the screen when the booking is made. */}
        <Route path="your-booking/:id" element={<Room />} />
        <Route path="your-booking" element={<FindBooking />} />
        <Route path="dining" element={<Amenity key="dining" name="dining" />} />
        <Route path="spa" element={<Amenity key="spa" name="spa" />} />
        <Route path="gym" element={<Amenity key="gym" name="gym" />} />
        <Route path="swimming" element={<Amenity key="swimming" name="swimming" />} />
        <Route path="aboutus" element={<About />} />
        <Route path="feedback" element={<Feedback />} />
        <Route path="login" element={<Login />} />
        <Route element={<AdminLayout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="userdetails" element={<Bookings />} />
          <Route path="amenities" element={<AmenityIncome />} />
          <Route path="roomratings" element={<Ratings />} />
        </Route>
        {/* Names from the menu that somebody may type, and old addresses */}
        <Route path="rooms" element={<Navigate to="/booking" replace />} />
        <Route path="breakfast" element={<Navigate to="/dining" replace />} />
        <Route path="pool" element={<Navigate to="/swimming" replace />} />
        <Route path="about" element={<Navigate to="/aboutus" replace />} />
        <Route path="manager" element={<Navigate to="/dashboard" replace />} />
        <Route path="b1" element={<Navigate to="/rooms/four-bed-suite" replace />} />
        <Route path="b2" element={<Navigate to="/rooms/twin-bed" replace />} />
        <Route path="b3" element={<Navigate to="/rooms/double-bed" replace />} />
        <Route path="b4" element={<Navigate to="/rooms/single-bed" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
