import React from 'react';
import { Navigate } from 'react-router-dom';
import { getAdminToken } from './api';

// Guards admin pages: redirects to /login when there is no (unexpired) admin token.
// The session is kept in localStorage until it expires or the admin logs out; it is NOT
// cleared when the tab is hidden or the page is reloaded.
const ProtectedRoute = ({ children }) => {
  const token = getAdminToken();

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;
