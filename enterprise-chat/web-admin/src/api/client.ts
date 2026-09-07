const TOKEN_KEY = 'admin_token';
const USER_KEY = 'admin_user';

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setSession(token: string, user: any) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getSessionUser(): any {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

/**
 * Generic request wrapper. Attaches the Bearer token and unwraps the
 * sally-enterprise { code, data, message } envelope.
 */
export async function request<T = any>(
  path: string,
  options: { method?: string; body?: any } = {}
): Promise<T> {
  const { method = 'GET', body } = options;
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    // Token invalid/expired -> force login.
    clearSession();
    if (!window.location.hash.includes('/login')) {
      window.location.hash = '#/login';
    }
    throw new Error('Unauthorized');
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch {
    throw new Error('Bad response');
  }

  if (json && typeof json.code === 'number' && json.code !== 0) {
    throw new Error(json.message || 'Request failed');
  }
  return (json && json.data !== undefined ? json.data : json) as T;
}

// Decode the JWT payload (no signature verification — the server verifies
// signatures on every API call; this is only for reading claims like isAdmin).
export function decodeTokenPayload(token: string): any {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(decodeURIComponent(escape(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))));
  } catch {
    return null;
  }
}

// Auth helpers
export async function login(email: string, password: string): Promise<string> {
  const token = await request<string>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  return token;
}
