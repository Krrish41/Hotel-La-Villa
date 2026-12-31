import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import AdminLayout from './admin/AdminLayout.jsx';
import AmenityIncome from './admin/AmenityIncome.jsx';
import Bookings from './admin/Bookings.jsx';
import Dashboard from './admin/Dashboard.jsx';
import Ratings from './admin/Ratings.jsx';
import { DEMO_MODE } from './api.js';
import DemoBar from './components/DemoBar.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import About from './pages/About.jsx';
import Amenity from './pages/Amenity.jsx';
import Booking from './pages/Booking.jsx';
import Feedback from './pages/Feedback.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Room from './pages/Room.jsx';

function Site() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <div className="site-top">
        {DEMO_MODE && <DemoBar />}
        <Header key={pathname} />
      </div>
      <main>
        <Outlet />
      </main>
      <Footer />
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
        <Route path="dining" element={<Amenity name="dining" />} />
        <Route path="spa" element={<Amenity name="spa" />} />
        <Route path="gym" element={<Amenity name="gym" />} />
        <Route path="swimming" element={<Amenity name="swimming" />} />
        <Route path="aboutus" element={<About />} />
        <Route path="feedback" element={<Feedback />} />
        <Route path="login" element={<Login />} />
        <Route element={<AdminLayout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="userdetails" element={<Bookings />} />
          <Route path="amenities" element={<AmenityIncome />} />
          <Route path="roomratings" element={<Ratings />} />
        </Route>
        <Route path="b1" element={<Navigate to="/rooms/four-bed-suite" replace />} />
        <Route path="b2" element={<Navigate to="/rooms/twin-bed" replace />} />
        <Route path="b3" element={<Navigate to="/rooms/double-bed" replace />} />
        <Route path="b4" element={<Navigate to="/rooms/single-bed" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
