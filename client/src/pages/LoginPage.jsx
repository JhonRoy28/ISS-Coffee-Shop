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
          <svg className="login-art__cup" viewBox="0 0 320 280" fill="none" aria-hidden="true">
            <path d="M111 62c-13-15 9-21-1-39M159 51c-11-16 11-22 0-40M206 63c-12-15 9-21-1-38" />
            <path d="M89 102h137l-14 120c-2 17-15 29-32 29h-46c-17 0-30-12-32-29L89 102Z" />
            <path d="M83 100c0-12 11-21 25-21h99c14 0 25 9 25 21v7H83v-7Z" />
            <path d="M109 117h97M116 214h82M227 125h20c19 0 30 14 27 30-3 15-15 25-31 25h-13" />
            <path d="M142 155c-12-12 7-22 18-11 11-11 30-1 18 11l-18 17-18-17Z" />
            <path d="M61 203c-17-10-25 10-9 19 15 9 25-10 9-19ZM256 219c-17-10-25 10-9 19 15 9 25-10 9-19Z" />
            <path d="m51 109 5 13 13 5-13 5-5 13-5-13-13-5 13-5 5-13ZM270 74l4 10 10 4-10 4-4 10-4-10-10-4 10-4 4-10Z" />
          </svg>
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
