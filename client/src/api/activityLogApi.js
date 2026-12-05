import { apiRequest } from './apiClient.js';

export function fetchActivityLogs({
  page = 1,
  limit = 20,
  role,
  action,
  username,
  from,
  to,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (role) params.set('role', role);
  if (action) params.set('action', action);
  if (username) params.set('username', username);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  return apiRequest(`/api/activity-logs?${params.toString()}`, {}, {
    fallbackMessage: 'Could not load activity history.',
  });
}
