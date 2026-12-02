import {
  AdminUserSummary,
  AuthUser,
  SavedProfile,
  UserPermission,
  UserStatus,
} from '../types/auth';

// Temporary toggle to disable registration/login without deleting auth code or data.
// Set VITE_ENABLE_AUTH=true (or change this to true) to restore authentication.
export const AUTH_ENABLED =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_ENABLE_AUTH === 'true';

// Configurable backend base URL for static hosting like GitHub Pages.
// Empty string falls back to same-origin relative /api/* paths in local dev / unified hosting.
const RAW_API_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
    ? String(import.meta.env.VITE_API_URL).trim().replace(/\/+$/, '')
    : '';

export function getApiBaseUrl(): string {
  return RAW_API_BASE_URL;
}

export function resolveApiUrl(urlPath: string): string {
  if (!urlPath.startsWith('/api/')) return urlPath;
  return RAW_API_BASE_URL ? `${RAW_API_BASE_URL}${urlPath}` : urlPath;
}

// Session token is held strictly in JS memory (never in localStorage or sessionStorage).
// Cross-reload persistence when Remember Me is enabled uses the server's HttpOnly cookie.
let inMemorySessionToken: string | null = null;
let sessionExpiredHandler: ((message?: string) => void) | null = null;

export function registerSessionExpiredHandler(
  handler: ((message?: string) => void) | null
): void {
  sessionExpiredHandler = handler;
}

// Remembered accounts on this device store ONLY non-sensitive usernames.
// Ranks (ADMIN/MEMBER) and statuses are always resolved fresh from the server.
const STORAGE_SAVED_USERNAMES = 'noventra_saved_accounts_v1';

export function loadSavedUsernames(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_USERNAMES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((u): u is string => typeof u === 'string' && u.trim().length > 0).slice(0, 12);
  } catch {
    return [];
  }
}

export function rememberSavedUsername(username: string): string[] {
  const clean = username.trim();
  if (!clean) return loadSavedUsernames();
  const existing = loadSavedUsernames().filter(
    (u) => u.toLowerCase() !== clean.toLowerCase()
  );
  const next = [clean, ...existing].slice(0, 12);
  try {
    localStorage.setItem(STORAGE_SAVED_USERNAMES, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function removeSavedUsername(username: string): string[] {
  const lower = username.trim().toLowerCase();
  const next = loadSavedUsernames().filter((u) => u.toLowerCase() !== lower);
  try {
    localStorage.setItem(STORAGE_SAVED_USERNAMES, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function setInMemorySessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getInMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const target = typeof input === 'string' ? resolveApiUrl(input) : input;
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'Noventra-Client');
  }
  if (AUTH_ENABLED && inMemorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }

  const res = await fetch(target, {
    ...init,
    credentials: AUTH_ENABLED ? 'include' : 'same-origin',
    headers,
  });

  if (AUTH_ENABLED && res.status === 401) {
    inMemorySessionToken = null;
    if (sessionExpiredHandler) {
      sessionExpiredHandler('Your session expired. Please sign in again.');
    }
  }
  return res;
}

async function apiRequest<T>(
  url: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const targetUrl = resolveApiUrl(url);
  const headers: Record<string, string> = {
    'X-Requested-With': 'Noventra-Client',
  };
  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(targetUrl, {
    method: options.method || 'GET',
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = (
    contentType.includes('application/json') ? await res.json().catch(() => ({})) : {}
  ) as T & { error?: string };

  if (!res.ok) {
    if (res.status === 405 || (!RAW_API_BASE_URL && contentType.includes('text/html'))) {
      throw new Error(
        RAW_API_BASE_URL
          ? `Backend endpoint rejected this request (HTTP ${res.status}). Check your VITE_API_URL server configuration.`
          : 'Backend server URL (VITE_API_URL) is not configured for static hosting. Deploy the Express server and set VITE_API_URL.'
      );
    }
    if (
      res.status === 401 &&
      !url.startsWith('/api/auth/login') &&
      !url.startsWith('/api/auth/register') &&
      !url.startsWith('/api/auth/claim-admin')
    ) {
      inMemorySessionToken = null;
      sessionExpiredHandler?.(data.error || 'Your session expired. Please sign in again.');
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchBootstrapStatus(): Promise<{ unclaimedAdmins: string[] }> {
  return apiRequest<{ unclaimedAdmins: string[] }>('/api/auth/bootstrap-status');
}

export async function fetchCurrentUser(): Promise<{ user: AuthUser | null; error?: string }> {
  const res = await fetch(resolveApiUrl('/api/auth/me'), {
    method: 'GET',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'Noventra-Client',
      ...(inMemorySessionToken ? { Authorization: `Bearer ${inMemorySessionToken}` } : {}),
    },
  });
  const contentType = res.headers.get('content-type') || '';
  const data = (
    contentType.includes('application/json') ? await res.json().catch(() => ({})) : {}
  ) as { user?: AuthUser | null; error?: string };

  if (!res.ok) {
    inMemorySessionToken = null;
    if ((res.status === 404 || res.status === 405) && !contentType.includes('application/json')) {
      return {
        user: null,
        error: RAW_API_BASE_URL
          ? 'Unable to reach the Noventra authentication API at VITE_API_URL.'
          : 'Backend server URL (VITE_API_URL) is not configured yet for static hosting.',
      };
    }
    return { user: null, error: data.error };
  }
  return { user: data.user ?? null };
}

export async function resolveSavedProfilesOnServer(
  usernames: string[]
): Promise<SavedProfile[]> {
  if (usernames.length === 0) return [];
  const data = await apiRequest<{ profiles: SavedProfile[] }>('/api/auth/saved-profiles', {
    method: 'POST',
    body: { usernames },
  });
  return data.profiles || [];
}

export async function saveUserLastRoute(route: string): Promise<void> {
  try {
    await apiRequest<{ lastRoute: string }>('/api/auth/last-route', {
      method: 'PUT',
      body: { route },
    });
  } catch {
    // Non-blocking background sync
  }
}

export async function loginWithPassword(
  username: string,
  password: string,
  rememberMe: boolean
): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser; sessionToken?: string }>('/api/auth/login', {
    method: 'POST',
    body: { username, password, rememberMe },
  });
  if (data.sessionToken) setInMemorySessionToken(data.sessionToken);
  return data.user;
}

export async function registerAccount(
  username: string,
  password: string,
  rememberMe: boolean
): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser; sessionToken?: string }>('/api/auth/register', {
    method: 'POST',
    body: { username, password, rememberMe },
  });
  if (data.sessionToken) setInMemorySessionToken(data.sessionToken);
  return data.user;
}

export async function claimAdminAccount(
  username: string,
  password: string,
  rememberMe: boolean
): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser; sessionToken?: string }>(
    '/api/auth/claim-admin',
    {
      method: 'POST',
      body: { username, password, rememberMe },
    }
  );
  if (data.sessionToken) setInMemorySessionToken(data.sessionToken);
  return data.user;
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } finally {
    setInMemorySessionToken(null);
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const data = await apiRequest<{ ok: boolean; sessionToken?: string }>(
    '/api/auth/change-password',
    {
      method: 'POST',
      body: { currentPassword, newPassword },
    }
  );
  if (data.sessionToken) setInMemorySessionToken(data.sessionToken);
}

export async function fetchAdminUsers(
  query: string,
  status: 'all' | UserStatus
): Promise<{ users: AuthUser[]; summary: AdminUserSummary }> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (status !== 'all') params.set('status', status);
  const qs = params.toString();
  return apiRequest<{ users: AuthUser[]; summary: AdminUserSummary }>(
    `/api/admin/users${qs ? `?${qs}` : ''}`
  );
}

export async function adminSetUserStatus(
  userId: string,
  status: UserStatus
): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser }>(
    `/api/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      body: { status },
    }
  );
  return data.user;
}

export async function adminSetUserPermissions(
  userId: string,
  permissions: UserPermission[]
): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser }>(
    `/api/admin/users/${encodeURIComponent(userId)}/permissions`,
    {
      method: 'PATCH',
      body: { permissions },
    }
  );
  return data.user;
}

export async function adminResetPassword(
  userId: string,
  newPassword: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(userId)}/reset-password`,
    {
      method: 'POST',
      body: { newPassword },
    }
  );
}

export async function adminDeleteAccount(userId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}
