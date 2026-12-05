import { FastifyInstance } from 'fastify';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import JSZip from 'jszip';
import Config from '../models/config';

/**
 * Locate the OnlyOffice plugin source directory (contains `index.html`,
 * `config.json`, `assets/`, `resources/`, `scripts/`, etc.).
 *
 * `__dirname` differs between dev (src/routes) and the esbuild bundle
 * (dist/bundle.js), so probe several candidates and pick the one that exists.
 */
function resolveDocChatDir(): string {
  const candidates = [
    // Bundle: dist/bundle.js -> ../public = server/public
    path.resolve(__dirname, '../public/only-chat/doc-chat'),
    // Dev via tsx: src/routes/onlyoffice-addin.ts -> ../../public = server/public
    path.resolve(__dirname, '../../public/only-chat/doc-chat'),
    // Process started from server/ root
    path.resolve(process.cwd(), 'public/only-chat/doc-chat'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

const DOC_CHAT_DIR = resolveDocChatDir();

/**
 * Plugin guid parsed from public/only-chat/doc-chat/config.json (cached once).
 * The editor's `autostart` list must reference plugins by this guid, while the
 * plugin URL itself goes into `pluginsData` — passing the URL in `autostart`
 * makes the editor look it up among installed plugins and never load ours.
 */
export function getDocChatPluginGuid(): string | null {
  try {
    const configPath = path.join(DOC_CHAT_DIR, 'config.json');
    const config = JSON.parse(readFileSync(configPath, 'utf8')) as { guid?: string };
    const guid = config?.guid?.trim();
    return guid ? guid : null;
  } catch (error) {
    console.warn('[onlyoffice-addin] failed to read plugin guid from config.json:', error);
    return null;
  }
}

/** Placeholder replaced inside built assets (e.g. index.html). */
const SERVER_URL_PLACEHOLDER = '{SERVER_URL}';

/**
 * File extensions eligible for the SERVER_URL placeholder replacement.
 * Restricting to known text formats avoids (theoretically) corrupting binary
 * assets by an accidental byte-sequence match.
 */
const TEXT_EXTENSIONS = new Set(['.html', '.htm', '.json', ]);

/** Parsed admin-configured site logo (a data URL). */
interface ParsedLogo {
  /** Whether the image is SVG (as opposed to a raster like PNG/JPG). */
  isSvg: boolean;
  /** Raw image bytes, ready to be written into the archive. */
  buffer: Buffer;
}

/**
 * Parse an admin-configured `site_logo` — stored as a data URL such as
 * `data:image/png;base64,...` — into raw bytes plus a format flag.
 * Returns null when the value is empty or not a valid base64 data URL.
 */
function parseLogoDataUrl(value: string): ParsedLogo | null {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(value.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) return null;
  return { isSvg: mime === 'image/svg+xml', buffer };
}


/**
 * Recursively collect every file under `dir`.
 * Returns relative paths (POSIX) used as the zip entry names, so the archive
 * contains the plugin files directly at the root (no extra wrapper folder).
 */
function walkFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const rel = path.relative(DOC_CHAT_DIR, full).split(path.sep).join('/');
    if (statSync(full).isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(rel);
    }
  }
  return results;
}

/**
 * Build the plugin zip in memory, replacing the SERVER_URL placeholder in any
 * text asset (e.g. index.html) with the caller-provided domain. When an admin
 * has configured a `site_logo`, the plugin's bundled logo files under
 * `resources/{dark,light}/icon.*` are overwritten with it, and index.html is
 * pointed at the corresponding resource path.
 */
async function buildPluginZip(serverUrl: string): Promise<Buffer> {
  if (!existsSync(DOC_CHAT_DIR)) {
    throw new Error(`Plugin directory not found: ${DOC_CHAT_DIR}`);
  }

  // Load the admin-configured site logo (a data URL) and site name. DB
  // failures are ignored so the download still works with the default bundled
  // logo / plugin name.
  let logo: ParsedLogo | null = null;
  let siteName = '';
  try {
    const configs = await Config.findAll({ where: { name: ['site_logo', 'site_name'] } });
    for (const config of configs) {
      if (config.name === 'site_logo' && config.value) {
        logo = parseLogoDataUrl(config.value);
      } else if (config.name === 'site_name' && config.value) {
        siteName = config.value.trim();
      }
    }
  } catch (err) {
    console.warn('Failed to load site config for OnlyOffice plugin:', err);
  }

  // Archive paths to overwrite with the configured logo bytes: the plugin
  // panel icons (light/dark) and the store listing icons.
  const pngLogoFiles =
    logo && !logo.isSvg
      ? [
          'resources/light/icon.png',
          'resources/light/icon@1.25x.png',
          'resources/light/icon@1.5x.png',
          'resources/light/icon@1.75x.png',
          'resources/light/icon@2x.png',
          'resources/dark/icon.png',
          'resources/dark/icon@1.25x.png',
          'resources/dark/icon@1.5x.png',
          'resources/dark/icon@1.75x.png',
          'resources/dark/icon@2x.png',
          'resources/store/icons/icon.png',
          'resources/store/icons/icon@1.25x.png',
          'resources/store/icons/icon@1.5x.png',
          'resources/store/icons/icon@1.75x.png',
          'resources/store/icons/icon@2x.png',
        ]
      : [];
  const svgLogoFiles =
    logo && logo.isSvg
      ? [
          'resources/light/icon.svg',
          'resources/dark/icon.svg',
          'resources/store/icons/icon.svg',
        ]
      : [];

  const zip = new JSZip();
  const files = walkFiles(DOC_CHAT_DIR);

  for (const rel of files) {
    const full = path.join(DOC_CHAT_DIR, rel);
    let content: Buffer | string = readFileSync(full);

    // Replace the server URL placeholder in text assets so the downloaded
    // package points to the accurate site domain. When no domain was given
    // the placeholder is replaced with '' so the plugin falls back to
    // same-origin requests (see site.enter.ts).
    const ext = path.extname(rel).toLowerCase();
    if (TEXT_EXTENSIONS.has(ext) && content.includes(SERVER_URL_PLACEHOLDER)) {
      content = content.toString('utf-8').replaceAll(SERVER_URL_PLACEHOLDER, serverUrl);
    }

    // Replace the plugin display name (name / nameLocale / offered) in
    // config.json with the admin-configured site name.
    if (siteName && rel === 'config.json') {
      try {
        const json = JSON.parse(content.toString('utf-8'));
        json.name = siteName;
        if (json.nameLocale && typeof json.nameLocale === 'object') {
          for (const locale of Object.keys(json.nameLocale)) {
            json.nameLocale[locale] = siteName;
          }
        }
        if ('offered' in json) {
          json.offered = siteName;
        }
        content = JSON.stringify(json, null, 4);
      } catch (err) {
        console.warn('Failed to rewrite config.json name for OnlyOffice plugin:', err);
      }
    }

    // Overwrite the bundled logo with the admin-configured site logo.
    if (logo) {
      if (pngLogoFiles.includes(rel) || svgLogoFiles.includes(rel)) {
        content = logo.buffer;
      } else if (rel === 'index.html') {
        let html = content
          .toString('utf-8')
          // Normalize a legacy absolute logo reference to a bundled resource.
          .replace('src="/logo.png"', 'src="resources/light/icon.png"');
        // For an SVG logo, point the loading image at the SVG asset.
        if (logo.isSvg) {
          html = html.replace('src="resources/light/icon.png"', 'src="resources/light/icon.svg"');
        }
        content = html;
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    zip.file(rel, content as any);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function onlyofficeAddinRoutes(fastify: FastifyInstance) {
  // GET /api/onlyoffice-addin/download?domain=<site-url>[&ext=plugin]
  //   Packages all files under public/only-chat/doc-chat into a zip (files at
  //   the archive root) and replaces {SERVER_URL} with the given domain. When
  //   `domain` is omitted, the placeholder is replaced with '' so the plugin
  //   falls back to same-origin requests. `ext` controls the download
  //   extension: `.zip` (default) or `.plugin`.
  fastify.get('/onlyoffice-addin/download', async (request, reply) => {
    const { domain, ext } = request.query as { domain?: string; ext?: string };

    // OnlyOffice plugins are loaded from static files (no same-origin runtime
    // available), so the packaged URL must be absolute whenever a domain is
    // provided. Normalize via `new URL(...).origin` to guarantee a safe value
    // before it is substituted into JS/HTML assets.
    let serverUrl = '';
    if (domain && domain.trim()) {
      let parsed: URL;
      try {
        parsed = new URL(domain.trim());
      } catch {
        return reply.code(400).send({
          code: -1,
          data: null,
          message: `Invalid domain: ${domain}`,
        });
      }
      if (!/^https?:$/.test(parsed.protocol)) {
        return reply.code(400).send({
          code: -1,
          data: null,
          message: `Invalid domain: ${domain}`,
        });
      }
      // WHATWG URL parsing tolerates some invalid host characters (e.g. `"`),
      // so validate the hostname explicitly before it is substituted into
      // JS/HTML assets: either a plain hostname (letters/digits/dots/hyphens)
      // or a bracketed IPv6 literal.
      const isValidHost =
        /^[a-zA-Z0-9._-]+$/.test(parsed.hostname) || /^\[[0-9a-fA-F:.]+\]$/.test(parsed.hostname);
      if (!isValidHost) {
        return reply.code(400).send({
          code: -1,
          data: null,
          message: `Invalid domain: ${domain}`,
        });
      }
      // Keep the URL path (e.g. https://host/sally-ai) — `origin` alone
      // would drop any base-path suffix the deployment lives under.
      serverUrl = (parsed.origin + parsed.pathname).replace(/\/+$/, '');
    } else {
      // No domain given: derive it from the current request, honoring the
      // proxy-forwarded protocol so reverse-proxied https deployments do not
      // produce mixed-content http URLs.
      const proto = (request.headers['x-forwarded-proto'] as string)?.split(',')[0].trim() || 'http';
      const host = request.headers.host;
      if (host) {
        serverUrl = `${proto}://${host}`.replace(/\/+$/, '');
      }
    }

    // OnlyOffice plugin packages are zips with a `.plugin` extension. Only
    // allow known extensions to avoid arbitrary filename injection.
    const filename = ext === 'plugin' ? 'doc-chat.plugin' : 'doc-chat.zip';

    try {
      const buffer = await buildPluginZip(serverUrl);
      reply
        .header('Content-Type', 'application/zip')
        .header('Content-Disposition', `attachment; filename="${filename}"`)
        .header('Content-Length', buffer.length.toString())
        // The archive is generated per-request (embeds the given domain), so
        // never serve a cached copy for a different domain.
        .header('Cache-Control', 'no-store')
        .send(buffer);
    } catch (err: any) {
      return reply.code(500).send({
        code: -1,
        data: null,
        message: err.message || 'Failed to package OnlyOffice plugin',
      });
    }
  });
}
