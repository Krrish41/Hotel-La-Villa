import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { DEMO_ADMIN, DEMO_MODE, currentAdmin, request, saveLogin } from '../api.js';
import { EmailField, Field, Form } from '../components/Form.jsx';
import { useTitle } from '../useTitle.js';
import VillaView from '../villa/VillaView.jsx';

export default function Login() {
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useTitle('Manager login');

  const logIn = async (event) => {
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
    <div className="full-scene">
      <VillaView />
      <Form className="panel login" onSubmit={logIn}>
        <h1>Manager login</h1>
        {DEMO_MODE && (
          <p>
            For the demo, log in with <code>{DEMO_ADMIN.email}</code> and the password <code>{DEMO_ADMIN.password}</code>.
          </p>
        )}
        <EmailField autoComplete="username" missing="Enter the email of the manager." />
        <Field label="Password" name="password" type="password" autoComplete="current-password" missing="Enter the password." />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button">Log in</button>
      </Form>
    </div>
  );
}
