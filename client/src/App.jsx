import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, ChevronDown, Coffee, LogOut, Menu, Package, Truck, Users } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AdminUsersPage from './pages/AdminUsersPage.jsx';
import InventoryOverview from './pages/InventoryOverview.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SetupPasswordPage from './pages/SetupPasswordPage.jsx';
import SuppliersPage from './pages/SuppliersPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import WelcomeScreen from './components/WelcomeScreen.jsx';
import { consumeWelcomeForSession } from './utils/welcomeSession.js';
import ActivityHistoryDrawer from './components/ActivityHistoryDrawer.jsx';

const APP_ROUTES = [
  { path: '/inventory', label: 'Inventory', icon: Package, element: <InventoryOverview /> },
  { path: '/suppliers', label: 'Suppliers', icon: Truck, element: <SuppliersPage /> },
  { path: '/reports', label: 'Reports & Analytics', icon: BarChart3, element: <ReportsPage /> },
];

function AppHeader({
  activityOpen,
  activityTriggerRef,
  logoutError,
  onLogout,
  onOpenActivity,
}) {
  const { user } = useAuth();
  const navigation = user?.role === 'admin'
    ? [...APP_ROUTES, { path: '/users', label: 'User accounts', icon: Users }]
    : APP_ROUTES;

  return (
    <header className="app-header">
      <Link className="brand" to="/inventory" aria-label="Brewstock inventory">
        <span className="brand__icon" aria-hidden="true"><Coffee size={18} /></span>
        <span className="brand__name">
          <strong>Brewstock</strong>
          <span>CAFE INVENTORY</span>
        </span>
      </Link>
      <nav className="app-nav" aria-label="Main navigation">
        <div className="app-nav__links">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) => `app-nav__link${isActive ? ' is-active' : ''}`}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
      <div className="app-header__actions">
        {user?.role === 'admin' && (
          <button
            ref={activityTriggerRef}
            className="activity-menu-trigger"
            type="button"
            aria-label="Open activity history"
            aria-expanded={activityOpen}
            aria-controls={activityOpen ? 'activity-history-drawer' : undefined}
            onClick={onOpenActivity}
          >
            <Menu size={19} aria-hidden="true" />
            <span>Activity History</span>
          </button>
        )}
        <details className="account-menu">
          <summary
            className="account-menu__trigger"
            aria-label={`Account menu for ${user?.name || 'current user'}`}
          >
            <span className="account__avatar" aria-hidden="true">
              {user?.name?.trim()?.charAt(0)?.toUpperCase() || 'U'}
            </span>
            <span className="account__name">
              <strong>{user?.name || 'Account'}</strong>
              <span>{user?.role || 'User'}</span>
            </span>
            <ChevronDown className="account-menu__chevron" size={16} aria-hidden="true" />
          </summary>
          <div className="account-menu__panel">
            <p className="account-menu__identity-label">Signed in as</p>
            <strong className="account-menu__identity">{user?.name || 'Brewstock user'}</strong>
            {user?.email && <span className="account-menu__email">{user.email}</span>}
            <span className="account-menu__role">{user?.role || 'User'}</span>
            <button type="button" className="account-menu__signout" onClick={onLogout}>
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </details>
      </div>
      {logoutError && (
        <p className="status-message status-message--error app-header__logout-error" role="alert">
          {logoutError}
        </p>
      )}
    </header>
  );
}

function AppFrame() {
  const { pathname } = useLocation();
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const welcomeCheckRef = useRef(false);
  const activityTriggerRef = useRef(null);
  const activeRoute = APP_ROUTES.find(({ path }) => path === pathname);

  useEffect(() => {
    if (welcomeCheckRef.current) return;
    welcomeCheckRef.current = true;
    if (consumeWelcomeForSession()) setWelcomeVisible(true);
  }, []);

  useEffect(() => {
    document.title = `${activeRoute?.label ?? (pathname === '/users' ? 'User accounts' : 'Inventory')} | Brewstock`;
  }, [activeRoute, pathname]);

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(error.message || 'Could not sign out. Please try again.');
    }
  };

  const closeWelcome = useCallback(() => setWelcomeVisible(false), []);
  const openActivity = useCallback(() => setActivityOpen(true), []);
  const closeActivity = useCallback(() => {
    setActivityOpen(false);
    window.requestAnimationFrame(() => activityTriggerRef.current?.focus());
  }, []);

  return (
    <>
      <AppHeader
        activityOpen={activityOpen}
        activityTriggerRef={activityTriggerRef}
        logoutError={logoutError}
        onLogout={handleLogout}
        onOpenActivity={openActivity}
      />
      <Outlet />
      {welcomeVisible && <WelcomeScreen user={user} onComplete={closeWelcome} />}
      {activityOpen && user?.role === 'admin' && <ActivityHistoryDrawer onClose={closeActivity} />}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/setup-password" element={<SetupPasswordPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppFrame />}>
              {APP_ROUTES.map(({ path, element }) => (
                <Route key={path} path={path} element={element} />
              ))}
              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/users" element={<AdminUsersPage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/inventory" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
