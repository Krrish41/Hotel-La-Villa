import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { DEMO_ADMIN, DEMO_MODE, currentAdmin, request, saveLogin } from '../api.js';
import { useTitle } from '../useTitle.js';
import villaNight from '../villa/villa-night.webp';

export default function Login() {
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useTitle('Manager login');

  const logIn = async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    try {
      const { token } = await request('/api/admin-login', { method: 'POST', body });
      saveLogin(token);
      navigate('/dashboard');
    } catch (e) {
      setError(e.message);
    }
  };

  if (currentAdmin()) return <Navigate to="/dashboard" replace />;
  return (
    <div className="full-scene night">
      <img src={villaNight} width="2016" height="1134" alt="" />
      <div>
        <h1>Manager login</h1>
        {DEMO_MODE && (
          <p>
            For the demo, log in with <code>{DEMO_ADMIN.email}</code> and the password <code>{DEMO_ADMIN.password}</code>.
          </p>
        )}
        <form className="panel" onSubmit={logIn}>
          <label>
            Email
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label>
            Password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button">Log in</button>
        </form>
      </div>
    </div>
  );
}
