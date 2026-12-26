const TOKEN_KEY = 'awaaz_access_token';
const USER_KEY = 'awaaz_user';
const BIZ_KEY = 'awaaz_business';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession(accessToken: string, user: unknown, business: unknown) {
  localStorage.setItem(TOKEN_KEY, accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (business) localStorage.setItem(BIZ_KEY, JSON.stringify(business));
}

export function getStoredUser() {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function getStoredBusiness() {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(BIZ_KEY) || 'null');
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(BIZ_KEY);
}

export async function apiFetch(path: string, options: RequestInit = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  let res = await fetch(path, { ...options, headers, credentials: 'include' });

  // Silent refresh on expired access token (Lab 5 pattern)
  if (res.status === 401) {
    const clone = await res.clone().json().catch(() => ({}));
    if (clone?.error?.code === 'TOKEN_EXPIRED') {
      const rr = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
      if (rr.ok) {
        const refreshed = await rr.json();
        localStorage.setItem(TOKEN_KEY, refreshed.data.accessToken);
        headers.Authorization = `Bearer ${refreshed.data.accessToken}`;
        res = await fetch(path, { ...options, headers, credentials: 'include' });
      }
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }
  return json;
}
