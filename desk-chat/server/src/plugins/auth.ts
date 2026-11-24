import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';

/**
 * User info extracted from the system license (set on each request).
 */
export interface UserInfo {
  email: string;
  version: string;
  licensedTo?: string;
  expiry?: string;
  [key: string]: unknown;
}

// Augment FastifyRequest with user-related properties
declare module 'fastify' {
  interface FastifyRequest {
    user: UserInfo;
    userEmail: string;
    userVersion: string;
  }
}

// Key used to store the system-wide activation in the access_key table
export const SYSTEM_ACTIVATION_KEY = '__system_activation__';

/** Dev-only mock user when web-admin–related APIs skip activation. */
const DEV_ADMIN_USER: UserInfo = {
  email: 'anonym@desk.chat',
  version: 'dev',
};

/**
 * Stable local identity for the free-use (non-activated) desk mode. Used for
 * history / usage scoping — must never change once shipped.
 */
export const LOCAL_USER: UserInfo = {
  email: 'local@desk.chat',
  version: 'local',
};

/** Paths used by desk web-admin (see web-admin/src/api and add-in pages). */
const LOCAL_WEB_ADMIN_API_PREFIXES = [
  '/api/admin',
  '/api/models',
  '/api/server-config',
  '/api/site',
  '/api/office-addin',
  '/api/wps-addin',
  '/api/onlyoffice-addin',
] as const;

function isLocalWebAdminApiPath(url: string): boolean {
  const path = url.split('?')[0];
  return LOCAL_WEB_ADMIN_API_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

/**
 * Local web-admin (Vite → proxy → desk server) does not implement separate admin login;
 * in non-production, allow the APIs above without Sally license / enterprise session.
 * Set SKIP_API_AUTH=true to force the same bypass in production (local debugging only).
 */
function shouldSkipActivationForLocalWebAdmin(): boolean {
  const flag = process.env.SKIP_API_AUTH;
  if (flag === 'true' || flag === '1') return true;
  return process.env.NODE_ENV !== 'production';
}

// Cache the license verification to avoid RSA crypto on every request.
// Re-verify once per minute.
let cachedUserData: { userData: UserInfo; expiresAt: number } | null = null;

// Enterprise desktop mode: when no Sally license is present, fall back to the
// server-side enterprise session (stored by POST /auth/enterprise/login). The
// session is validated against the enterprise server before being trusted.
let cachedEnterpriseAuth: { userData: UserInfo; expiresAt: number } | null = null;

async function resolveUserFromEnterpriseSession(): Promise<UserInfo | null> {
  const now = Date.now();
  if (cachedEnterpriseAuth && now < cachedEnterpriseAuth.expiresAt) {
    return cachedEnterpriseAuth.userData;
  }
  const { verifyAnyEnterpriseSource } = await import('../service/enterprise-auth');
  const verified = await verifyAnyEnterpriseSource();
  if (!verified) return null;
  const userData: UserInfo = {
    email: verified.email,
    version: 'enterprise',
    expiry: verified.expiry as string | undefined,
    licensedTo: verified.email,
  };
  cachedEnterpriseAuth = { userData, expiresAt: now + 60_000 };
  return userData;
}

export function invalidateEnterpriseAuthCache() {
  cachedEnterpriseAuth = null;
}

async function resolveUserFromLicense(): Promise<UserInfo | null> {
  const now = Date.now();
  if (cachedUserData && now < cachedUserData.expiresAt) {
    return cachedUserData.userData;
  }

  // First try online token
  const { hasToken, getCachedUserState, isUserStateExpired, clearToken } = await import('../service/online-auth');
  const online = await hasToken();
  if (online) {
    const userState = await getCachedUserState();
    // Expired online license → don't trust the cached state; clear credentials
    // so the user is forced to re-activate.
    if (isUserStateExpired(userState)) {
      clearToken().catch(() => { /* ignore */ });
      return null;
    }
    if (userState && userState.email) {
      const email = userState.email;
      const version = userState.version || 'basic';
      const userData: UserInfo = { email, version, expiry: userState.exp };
      cachedUserData = { userData, expiresAt: now + 60_000 };
      return userData;
    }
  }

  // Fallback to offline RSA verification
  const { getAccessKey } = await import('../service/access');
  const { verifyLicense, getLicenseVersion } = await import('../utils/license');
  const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
  if (!token) return null;

  const result = await verifyLicense(token);
  if (!result.valid) return null;

  const licenseData = result.data || {};
  const email =  licenseData.user;
  const version = getLicenseVersion(licenseData);

  const userData: UserInfo = { email, version, expiry: licenseData.expiry };
  cachedUserData = { userData, expiresAt: now + 60_000 }; // cache 60 seconds
  return userData;
}

// Clear cache so next request re-verifies (call after activation / deactivation)
export function invalidateActivationCache() {
  cachedUserData = null;
}

async function authPlugin(fastify: FastifyInstance) {
  // Decorate request with legacy properties
  fastify.decorateRequest('userEmail', '');
  fastify.decorateRequest('userVersion', '');

  // Global hook: check system activation on every request (cached)
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const url = request.url;

    // Only check activation for API routes (/api/*)
    // Skip auth routes, static assets, health check, and the SPA homepage
    if (!url.startsWith('/api/') || url.startsWith('/api/auth/')) {
      return;
    }

    if (isLocalWebAdminApiPath(url) && shouldSkipActivationForLocalWebAdmin()) {
      request.user = DEV_ADMIN_USER;
      request.userEmail = DEV_ADMIN_USER.email;
      request.userVersion = DEV_ADMIN_USER.version;
      return;
    }

    const userData = await resolveUserFromLicense();
    if (!userData) {
      // Enterprise desktop mode: fall back to the server-side enterprise session.
      const enterpriseUser = await resolveUserFromEnterpriseSession();
      if (!enterpriseUser) {
        // Free-use local mode: no Sally license and no enterprise session —
        // serve the stable local identity instead of rejecting the request.
        // Sally-only routes must enforce their own credentials internally.
        request.user = LOCAL_USER;
        request.userEmail = LOCAL_USER.email;
        request.userVersion = LOCAL_USER.version;
        return;
      }
      request.user = enterpriseUser;
      request.userEmail = enterpriseUser.email;
      request.userVersion = enterpriseUser.version;
      return;
    }

    // Set both the new `request.user` and legacy `request.userEmail` / `request.userVersion`
    request.user = userData;
    request.userEmail = userData.email;
    request.userVersion = userData.version;
  });
}

/**
 * Resolve the current user for non-/api routes (e.g. /workspace static files).
 * Same trust chain as the global auth hook: Sally license first, then the
 * server-side enterprise session. Returns null when unauthenticated.
 */
export async function resolveRequestUser(): Promise<UserInfo | null> {
  const licenseUser = await resolveUserFromLicense();
  if (licenseUser) return licenseUser;
  const enterpriseUser = await resolveUserFromEnterpriseSession();
  if (enterpriseUser) return enterpriseUser;
  return LOCAL_USER;
}

/** Get user email from request */
export function getUserEmail(request: FastifyRequest): string {
  return request.user?.email || '';
}

/** Get full user info */
export function getUser(request: FastifyRequest): UserInfo {
  return request.user || { email: '', version: '' };
}

// Wrap with fastify-plugin to break encapsulation
export default fp(authPlugin, { name: 'auth' });