export const DOMAIN_NAME = process.env.DOMAIN_NAME || "http://localhost:3000";
export const SITE_NAME = process.env.SITE_NAME || "Sally Enterprise";
export const ADMIN_EMAILS = process.env.ADMIN_EMAILS?.split(",") || [];
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin";
export const JWT_SECRET = process.env.JWT_SECRET || "sally-enterprise-dev-secret-change-me";
export const ENABLE_REGIST = process.env.ENABLE_REGIST !== 'false';
/** Master switch for plugin auto-registration/login (POST /auth/plugin-sso). */
export const ENABLE_PLUGIN_SSO = process.env.ENABLE_PLUGIN_SSO !== 'false';