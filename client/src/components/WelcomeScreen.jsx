import { useCallback, useEffect, useRef, useState } from 'react';
import { Coffee } from 'lucide-react';
import './WelcomeScreen.css';

const getTimeGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
};

const formatRole = (role) => {
  if (!role) return 'Team member';
  return `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}`;
};

export default function WelcomeScreen({ user, onComplete }) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const name = user?.name?.trim() || 'there';
  const timeGreeting = getTimeGreeting();
  const role = formatRole(user?.role);

  const dismiss = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(dismiss, 2500);
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') dismiss();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismiss]);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(onComplete, 240);
    return () => window.clearTimeout(timer);
  }, [closing, onComplete]);

  return (
    <div
      className={`welcome-screen${closing ? ' is-closing' : ''}`}
      onClick={dismiss}
      aria-hidden={closing ? 'true' : undefined}
    >
      <section className="welcome-screen__card" role="status" aria-live="polite" aria-atomic="true">
        <div className="welcome-screen__coffee" aria-hidden="true">
          <div className="welcome-screen__steam">
            <span />
            <span />
            <span />
          </div>
          <Coffee className="welcome-screen__cup" size={54} strokeWidth={1.6} />
        </div>
        <p className="welcome-screen__time">{timeGreeting}</p>
        <h1 className="welcome-screen__title">Welcome back, {name}!</h1>
        <p className="welcome-screen__role">{role}</p>
        <div className="welcome-screen__progress" aria-hidden="true">
          <span />
        </div>
        <button
          type="button"
          className="welcome-screen__skip"
          onClick={dismiss}
          aria-label="Skip welcome screen"
        >
          Skip
        </button>
      </section>
    </div>
  );
}
