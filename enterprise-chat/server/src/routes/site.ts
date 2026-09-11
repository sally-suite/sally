import { FastifyInstance } from 'fastify';
import fs from 'fs';
import path from 'path';
import Config from '../models/config';

/**
 * Public, read-only site configuration endpoint.
 *
 * The admin panel writes these settings via POST /api/admin/config
 * (admin-only). This route is the READ path for end users (the C-end chat
 * client), so it deliberately requires NO authentication and only exposes a
 * whitelist of non-sensitive keys.
 *
 * Compatibility: keys that are absent from the config table fall back to
 * sensible defaults, so a C-end deployment that has never been configured by
 * an admin keeps working out of the box.
 */
const PUBLIC_CONFIG_KEYS = [
  'site_name',
  'domain_name',
  'site_logo',
  'enable_dark',
  'supported_languages',
  'enable_regist',
  'allow_model_select',
  'allow_model_config',
  'contact_email',
  'contact_url',
  // Brand primary color (#RRGGBB) configured by the admin; '' → client keeps
  // its built-in default theme color.
  'primary_color',
  // Outlook add-in MSAL public-client settings. The client id is NOT a secret
  // (it is embedded in the plugin bundle anyway); it is exposed so the Outlook
  // add-in can initialize MSAL with an enterprise-registered Azure app without
  // rebuilding the plugin.
  'outlook_graph_client_id',
  'outlook_graph_authority',
];

const DEFAULTS: Record<string, string> = {
  site_name: 'Sally Enterprise',
  site_logo: '',
  primary_color: '',
  supported_languages: '',
  enable_regist: 'true',
  allow_model_select: 'true',
  allow_model_config: 'true',
  // Matches the client id historically hardcoded in
  // outlook-chat/src/_share/add-on/outlook-auth.ts.
  outlook_graph_client_id: 'd421ac7a-557d-40cd-b03f-72e4d3b05b3e',
  outlook_graph_authority: 'https://login.microsoftonline.com/common',
};

/**
 * Parse an admin-configured `site_logo` value into raw bytes plus its MIME.
 *
 * The value is normally a base64 data URL (`data:image/png;base64,...`, as
 * produced by FileReader.readAsDataURL in web-admin), but for robustness we
 * also accept non-base64 data URLs such as `data:image/svg+xml;utf8,<svg...>`
 * or bare URL-encoded data (`data:image/svg+xml,%3Csvg...`).
 * Returns null when the value is empty or not a recognizable data URL.
 */
function parseLogoDataUrl(
  value: string
): { mime: string; buffer: Buffer } | null {
  const trimmed = value.trim();
  const match = /^data:([^;,]+)((?:;[^;,]+)*),([\s\S]+)$/i.exec(trimmed);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const params = match[2].toLowerCase();
  const payload = match[3];
  let buffer: Buffer;
  if (params.includes(';base64')) {
    buffer = Buffer.from(payload, 'base64');
  } else {
    // URL-encoded (percent-escaped) payload; keep it as UTF-8 text bytes.
    buffer = Buffer.from(decodeURIComponent(payload), 'utf-8');
  }
  if (buffer.length === 0) return null;
  return { mime, buffer };
}

/**
 * GET /logo.png, /logo.svg, /favicon.ico — dynamic override of the bundled
 * static logos.
 *
 * The site logo is admin-configured and stored in the DB as a data URL
 * (see web-admin/src/pages/Config.tsx). Because the site may be deployed as
 * multiple instances sharing different config DBs, the static
 * `public/logo.*` cannot be replaced per instance. Instead these routes
 * intercept each logo request (explicit Fastify routes take precedence over
 * @fastify/static's wildcard) and serve:
 *   1. the admin-configured logo bytes (any image format — PNG/JPG/WebP/SVG)
 *      when `site_logo` is set, regardless of which path was requested, or
 *   2. the bundled `public/logo.png` / `public/logo.svg` as fallback (favicon
 *      falls back to logo.png; also used when the DB is unreachable, so the
 *      default logo always renders).
 *
 * Serving SVG uploads via /logo.png works because the Content-Type is taken
 * from the data URL's MIME (e.g. image/svg+xml), and browsers render SVG
 * inside <img> based on that header, not the URL extension.
 *
 * The path is NOT derived from __dirname here: in production the whole server
 * is bundled into dist/bundle.js, so __dirname points at dist/. The publicDir
 * is passed in by app.ts, which resolves it correctly for dev/tsc/bundle.
 */
export async function logoRoutes(
  fastify: FastifyInstance,
  opts: { publicDir: string }
) {
  const defaultPngPath = path.join(opts.publicDir, 'logo.png');
  const defaultSvgPath = path.join(opts.publicDir, 'logo.svg');

  async function logoHandler(_request: any, reply: any) {
    // `request.raw.url` may contain a query string; strip it.
    const urlPath = (_request.raw?.url || '/logo.png').split('?')[0];

    try {
      const row = await Config.findOne({ where: { name: 'site_logo' } });
      const parsed = parseLogoDataUrl(row?.value || '');
      if (parsed) {
        // Short max-age so admin logo changes propagate to browsers quickly.
        return reply
          .header('Content-Type', parsed.mime)
          .header('Cache-Control', 'public, max-age=300')
          .send(parsed.buffer);
      }
    } catch (err) {
      console.warn('Failed to load configured site logo, using default:', err);
    }

    // Not configured / invalid / DB error → stream the bundled default logo.
    // favicon.ico has no bundled counterpart, so it falls back to logo.png.
    const isSvg = urlPath === '/logo.svg' && fs.existsSync(defaultSvgPath);
    const defaultLogoPath = isSvg ? defaultSvgPath : defaultPngPath;
    if (!fs.existsSync(defaultLogoPath)) {
      return reply.code(404).send({ error: 'Logo not found' });
    }
    reply
      .header('Content-Type', isSvg ? 'image/svg+xml' : 'image/png')
      .header('Cache-Control', 'public, max-age=300');
    return reply.send(fs.createReadStream(defaultLogoPath));
  }

  for (const route of ['/logo.png', '/logo.svg', '/favicon.ico']) {
    fastify.get(route, logoHandler);
  }
}

export async function siteRoutes(fastify: FastifyInstance) {
  // GET /api/site/config
  fastify.get('/config', async () => {
    try {
      const rows = await Config.findAll({ where: { name: PUBLIC_CONFIG_KEYS } });
      const map: Record<string, string> = {};
      for (const row of rows) {
        map[row.name] = row.value;
      }

      const supported_languages = (map.supported_languages || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      return {
        code: 0,
        data: {
          site_name: map.site_name || DEFAULTS.site_name,
          domain_name: map.domain_name || '',
          site_logo: map.site_logo || DEFAULTS.site_logo,
          // Stored as 'true'/'false'; anything absent or not exactly 'false'
          // keeps dark mode enabled (matching the admin panel's default).
          enable_dark: map.enable_dark !== 'false',
          supported_languages,
          // Self-registration is allowed unless an admin explicitly disabled it
          // (mirrors the admin panel's enable_regist default of true).
          enable_regist: (map.enable_regist || DEFAULTS.enable_regist) !== 'false',
          // Whether end users may select/switch the model and tweak model params
          // (both default to allowed).
          allow_model_select: (map.allow_model_select || DEFAULTS.allow_model_select) !== 'false',
          allow_model_config: (map.allow_model_config || DEFAULTS.allow_model_config) !== 'false',
          // Contact info ("contact us"): stored trimmed by the admin panel;
          // absent or blank → empty string so the UI hides the entry.
          contact_email: (map.contact_email || '').trim(),
          contact_url: (map.contact_url || '').trim(),
          // Brand primary color. Only well-formed #RRGGBB values are exposed;
          // anything else (absent / blank / malformed) falls back to '' which
          // the client interprets as "keep the built-in default theme".
          primary_color: /^#[0-9a-fA-F]{6}$/.test((map.primary_color || '').trim())
            ? (map.primary_color || '').trim().toLowerCase()
            : DEFAULTS.primary_color,
          // Outlook add-in MSAL settings (see PUBLIC_CONFIG_KEYS above).
          outlook_graph_client_id: (map.outlook_graph_client_id || DEFAULTS.outlook_graph_client_id).trim(),
          outlook_graph_authority: (map.outlook_graph_authority || DEFAULTS.outlook_graph_authority).trim(),
        },
        message: '',
      };
    } catch (error) {
      console.error('Failed to load site config:', error);
      return { code: 1, message: 'Failed to get site config' };
    }
  });
}

