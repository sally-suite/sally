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
 * 通用请求封装。桌面版为单用户本机场景，无需登录鉴权：
 * 直接请求本机 server 并解包 { code, data, message } 响应壳。
 */
export async function request<T = any>(
  path: string,
  options: { method?: string; body?: any } = {}
): Promise<T> {
  const { method = 'GET', body } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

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

