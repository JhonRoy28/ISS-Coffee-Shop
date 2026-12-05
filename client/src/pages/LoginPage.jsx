import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { queueWelcomeForSession } from '../utils/welcomeSession.js';

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <p className="status-message" role="status">Checking your session...</p>;
  if (user) return <Navigate to="/inventory" replace />;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      queueWelcomeForSession();
      const destination = location.state?.from?.pathname || '/inventory';
      navigate(destination, { replace: true });
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page auth-page">
      <section className="login-card" aria-label="Brewstock sign in">
        <div className="login-art">
          <img
            className="login-art__photo"
            src="/brewstock-login-coffee.jpg"
            alt=""
            aria-hidden="true"
          />
          <div className="login-art__copy">
            <h2>Find your flow.</h2>
            <p>Keep every cup and cafe detail in good supply.</p>
          </div>
        </div>

        <div className="login-form-panel">
          <div className="login-form-panel__brand" aria-label="Brewstock">
            <span className="login-form-panel__mark" aria-hidden="true">B</span>
            <span>Brewstock</span>
          </div>
          <div className="login-form-panel__heading">
            <h1 id="login-title">Welcome back.</h1>
            <p>Please sign in to your account.</p>
          </div>
          {error && <p className="status-message status-message--error" role="alert">{error}</p>}
          <form className="auth-form" onSubmit={submit}>
            <label className="form-field">
              Email address
              <input
                type="email"
                name="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                maxLength={254}
              />
            </label>
            <label className="form-field">
              Password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                maxLength={128}
              />
            </label>
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <p className="login-form-panel__footer">CAFE INVENTORY MANAGEMENT</p>
        </div>
      </section>
    </main>
  );
}
