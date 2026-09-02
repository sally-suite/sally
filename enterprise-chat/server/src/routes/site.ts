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
];

const DEFAULTS: Record<string, string> = {
  site_name: 'Sally Enterprise',
  site_logo: '',
  supported_languages: '',
  enable_regist: 'true',
  allow_model_select: 'true',
  allow_model_config: 'true',
};

/**
 * GET /logo.png — dynamic override of the bundled static logo.
 *
 * The site logo is admin-configured and stored in the DB as a data URL
 * (see web-admin/src/pages/Config.tsx). Because the site may be deployed as
 * multiple instances sharing different config DBs, the static
 * `public/logo.png` cannot be replaced per instance. Instead this route
 * intercepts every `/logo.png` request (explicit Fastify routes take
 * precedence over @fastify/static's wildcard) and serves:
 *   1. the admin-configured logo bytes when `site_logo` is set, or
 *   2. the bundled `public/logo.png` as fallback (also used when the DB is
 *      unreachable, so the default logo always renders).
 *
 * The path is NOT derived from __dirname here: in production the whole server
 * is bundled into dist/bundle.js, so __dirname points at dist/. The publicDir
 * is passed in by app.ts, which resolves it correctly for dev/tsc/bundle.
 */
export async function logoRoutes(
  fastify: FastifyInstance,
  opts: { publicDir: string }
) {
  const defaultLogoPath = path.join(opts.publicDir, 'logo.png');

  fastify.get('/logo.png', async (_request, reply) => {
    try {
      const row = await Config.findOne({ where: { name: 'site_logo' } });
      const match = /^data:([^;,]+);base64,(.+)$/s.exec((row?.value || '').trim());
      if (match) {
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length > 0) {
          // Short max-age so admin logo changes propagate to browsers quickly.
          return reply
            .header('Content-Type', match[1])
            .header('Cache-Control', 'public, max-age=300')
            .send(buffer);
        }
      }
    } catch (err) {
      console.warn('Failed to load configured site logo, using default:', err);
    }

    // Not configured / invalid / DB error → stream the bundled default logo.
    if (!fs.existsSync(defaultLogoPath)) {
      return reply.code(404).send({ error: 'Logo not found' });
    }
    reply
      .header('Content-Type', 'image/png')
      .header('Cache-Control', 'public, max-age=300');
    return reply.send(fs.createReadStream(defaultLogoPath));
  });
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
        },
        message: '',
      };
    } catch (error) {
      console.error('Failed to load site config:', error);
      return { code: 1, message: 'Failed to get site config' };
    }
  });
}

