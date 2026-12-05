import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { fetchActivityLogs } from '../api/activityLogApi.js';

const PAGE_SIZE = 20;
const exactTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'admin', label: 'Admin' },
  { value: 'staff', label: 'Staff' },
  { value: 'login', label: 'Login' },
  { value: 'logout', label: 'Logout' },
];

const getRelativeTime = (timestamp) => {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return 'Unknown time';
  const elapsedMinutes = Math.floor(Math.max(0, Date.now() - date.getTime()) / 60_000);
  if (elapsedMinutes < 1) return 'Just now';
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours} hr ago`;
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 30) return `${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago`;
  const elapsedMonths = Math.floor(elapsedDays / 30);
  if (elapsedMonths < 12) return `${elapsedMonths} mo ago`;
  const elapsedYears = Math.floor(elapsedMonths / 12);
  return `${elapsedYears} yr ago`;
};

const getExactTime = (timestamp) => {
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime()) ? exactTimeFormat.format(date) : 'Unknown time';
};

const getFilterParams = (filter) => {
  if (filter === 'admin' || filter === 'staff') return { role: filter };
  if (filter === 'login') return { action: 'login' };
  if (filter === 'logout') return { action: 'logout' };
  return {};
};

function ActivitySkeleton() {
  return (
    <div className="activity-history__skeleton-list" role="status">
      <span className="sr-only">Loading activity history…</span>
      <div aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="activity-skeleton" key={index}>
            <span className="activity-skeleton__avatar" />
            <span className="activity-skeleton__lines">
              <span />
              <span />
            </span>
            <span className="activity-skeleton__time" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ActivityHistoryDrawer({ onClose }) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [requestNumber, setRequestNumber] = useState(0);
  const drawerRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    const firstPage = page === 1;
    const filterParams = getFilterParams(filter);
    if (firstPage) {
      setLogs([]);
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError('');

    fetchActivityLogs({
      page,
      limit: PAGE_SIZE,
      ...filterParams,
      username: debouncedSearch || undefined,
    })
      .then((data) => {
        if (!active) return;
        setLogs((current) => firstPage ? data.logs : [...current, ...data.logs]);
        setTotalPages(data.pagination.totalPages);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Could not load activity history.');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => { active = false; };
  }, [filter, debouncedSearch, page, requestNumber]);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = drawerRef.current?.querySelectorAll(
        'button:not([disabled]), input:not([disabled])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const loadMore = () => {
    if (!loadingMore && page < totalPages) setPage((current) => current + 1);
  };

  return (
    <div
      className="activity-history-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="activity-history-drawer"
        id="activity-history-drawer"
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-history-title"
        aria-busy={loading || loadingMore}
      >
        <header className="activity-history__header">
          <div>
            <p className="eyebrow">Admin tools</p>
            <h2 id="activity-history-title">Activity History</h2>
            <p>Recent sign-ins, sign-outs, and failed attempts.</p>
          </div>
          <button
            ref={closeButtonRef}
            className="activity-history__close"
            type="button"
            aria-label="Close activity history"
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="activity-history__filters" aria-label="Filter activity">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              className={`activity-filter${filter === value ? ' is-active' : ''}`}
              type="button"
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="activity-history__search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search usernames</span>
          <input
            type="search"
            value={search}
            placeholder="Search usernames"
            maxLength={100}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        {error && (
          <div className="activity-history__error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setRequestNumber((current) => current + 1)}>
              Try again
            </button>
          </div>
        )}

        <div className="activity-history__content" aria-live="polite">
          {loading ? (
            <ActivitySkeleton />
          ) : logs.length ? (
            <ul className="activity-history__list">
              {logs.map((log) => {
                const actionLabel = log.action === 'failed_login'
                  ? 'Failed'
                  : log.action === 'login' ? 'Login' : 'Logout';
                const roleLabel = log.role
                  ? `${log.role.charAt(0).toUpperCase()}${log.role.slice(1)}`
                  : 'Unknown';
                const fullDate = new Date(log.timestamp);
                return (
                  <li className="activity-log" key={log._id}>
                    <span className="activity-log__avatar" aria-hidden="true">
                      {log.username?.trim()?.charAt(0)?.toUpperCase() || '?'}
                    </span>
                    <div className="activity-log__details">
                      <strong className="activity-log__username">{log.username}</strong>
                      <div className="activity-log__badges">
                        <span className={`activity-role activity-role--${log.role || 'unknown'}`}>
                          {roleLabel}
                        </span>
                        <span className={`activity-action activity-action--${log.action}`}>
                          {actionLabel}
                        </span>
                      </div>
                    </div>
                    <time
                      className="activity-log__time"
                      dateTime={log.timestamp}
                      title={Number.isFinite(fullDate.getTime()) ? fullDate.toLocaleString() : ''}
                    >
                      <span className="activity-log__exact-time">{getExactTime(log.timestamp)}</span>
                      <span className="activity-log__relative-time">{getRelativeTime(log.timestamp)}</span>
                    </time>
                  </li>
                );
              })}
            </ul>
          ) : !error ? (
            <div className="activity-history__empty">
              <span className="activity-history__empty-mark" aria-hidden="true">✓</span>
              <h3>No activity found</h3>
              <p>New sign-ins and sign-outs will appear here.</p>
            </div>
          ) : null}
          {loadingMore && <ActivitySkeleton />}
        </div>

        {!loading && logs.length > 0 && page < totalPages && (
          <button
            className="activity-history__load-more"
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        )}
      </aside>
    </div>
  );
}
