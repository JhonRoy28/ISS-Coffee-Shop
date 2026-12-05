const PENDING_WELCOME_KEY = 'brewstock:pending-welcome';

export function queueWelcomeForSession() {
  try {
    window.sessionStorage.setItem(PENDING_WELCOME_KEY, 'pending');
  } catch (error) {
    console.error('Could not save the Brewstock welcome state for this session.', error);
  }
}

export function consumeWelcomeForSession() {
  try {
    if (window.sessionStorage.getItem(PENDING_WELCOME_KEY) !== 'pending') return false;
    window.sessionStorage.removeItem(PENDING_WELCOME_KEY);
    return true;
  } catch (error) {
    console.error('Could not read the Brewstock welcome state for this session.', error);
    return false;
  }
}
