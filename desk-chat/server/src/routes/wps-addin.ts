import { FastifyInstance } from 'fastify';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import os from 'os';

// ─────────────────────────────────────────────
// Platform-specific constants
// ─────────────────────────────────────────────

const WPS_ADDONS = [
  {
    name: 'wps-doc',
    type: 'wps',
    entry: '/wps-doc/entry/',
  },
  {
    name: 'wps-sheet',
    type: 'et',
    entry: '/wps-sheet/entry/',
  },
  {
    name: 'wps-slide',
    type: 'wpp',
    entry: '/wps-slide/entry/',
  },
];

/**
 * Generate a single <jspluginonline> element for an addon.
 */
function pluginXml(addon: typeof WPS_ADDONS[number], hostname: string): string {
  return `<jspluginonline name="${addon.name}" install="${hostname}" url="${hostname}${addon.entry}" type="${addon.type}" debug=""/>`;
}

/**
 * Generate publish.xml content, merging with an existing file if present.
 *
 * - If publish.xml does not exist, create one from scratch.
 * - If it exists, parse existing <jspluginonline> entries and only
 *   append new plugins whose `name` attribute is not already present.
 */
function generatePublishXml(hostname: string, existingPath?: string): string {
  const desired = WPS_ADDONS.map((a) => ({
    name: a.name,
    xml: pluginXml(a, hostname),
  }));

  // ── No existing file → create fresh ──
  if (!existingPath || !existsSync(existingPath)) {
    const plugins = desired.map((d) => d.xml).join('');
    return `<?xml version="1.0" encoding="UTF-8"?><jsplugins>${plugins}</jsplugins>`;
  }

  // ── Existing file → merge ──
  const raw = readFileSync(existingPath, 'utf-8');

  // Extract names already declared in the file.
  // We look for name="xxx" inside <jspluginonline .../> tags.
  const existingNames = new Set<string>();
  const re = /<jspluginonline[^>]*\bname="([^"]*)"[^>]*\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    existingNames.add(m[1]);
  }

  // Which of our desired plugins are NOT already in the file?
  const missing = desired.filter((d) => !existingNames.has(d.name));

  // If nothing is missing, return the existing content untouched.
  if (missing.length === 0) {
    return raw;
  }

  // Append new plugins just before the closing </jsplugins> tag.
  const closingTag = '</jsplugins>';
  const idx = raw.lastIndexOf(closingTag);
  if (idx === -1) {
    // Malformed file? Rebuild from scratch.
    const plugins = desired.map((d) => d.xml).join('');
    return `<?xml version="1.0" encoding="UTF-8"?><jsplugins>${plugins}</jsplugins>`;
  }

  const newPluginsXml = missing.map((d) => d.xml).join('');
  return raw.slice(0, idx) + newPluginsXml + raw.slice(idx);
}

// ─────────────────────────────────────────────
// WPS installation directories
// ─────────────────────────────────────────────

/**
 * Get the WPS jsaddons directory on macOS.
 */
function getWpsAddonsDirMacOS(): string {
  return path.join(
    os.homedir(),
    'Library',
    'Containers',
    'com.kingsoft.wpsoffice.mac',
    'Data',
    '.kingsoft',
    'wps',
    'jsaddons'
  );
}

/**
 * Get the WPS jsaddons directory on Windows.
 */
function getWpsAddonsDirWindows(): string {
  return path.join(
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
    'kingsoft',
    'wps',
    'jsaddons'
  );
}

/**
 * Detect if WPS Office is installed on the current platform.
 */
async function detectWpsInstalled(): Promise<boolean> {
  if (process.platform === 'darwin') {
    const dir = getWpsAddonsDirMacOS();
    // Check if the WPS container directory exists
    const containerDir = path.join(
      os.homedir(),
      'Library',
      'Containers',
      'com.kingsoft.wpsoffice.mac'
    );
    return existsSync(containerDir);
  }

  if (process.platform === 'win32') {
    // Check if the WPS addons directory exists (created when WPS is installed)
    const dir = getWpsAddonsDirWindows();
    // Check parent dir existence as a proxy for WPS being installed
    const wpsDir = path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'kingsoft',
      'wps'
    );
    return existsSync(wpsDir);
  }

  return false;
}

// ─────────────────────────────────────────────
// WPS manifest install
// ─────────────────────────────────────────────

async function installWpsManifestMacOS(hostname: string): Promise<string> {
  const dir = getWpsAddonsDirMacOS();
  mkdirSync(dir, { recursive: true });

  const destPath = path.join(dir, 'publish.xml');
  const xmlContent = generatePublishXml(hostname, destPath);
  writeFileSync(destPath, xmlContent, 'utf-8');

  return destPath;
}

async function installWpsManifestWindows(hostname: string): Promise<string> {
  const dir = getWpsAddonsDirWindows();
  mkdirSync(dir, { recursive: true });

  const destPath = path.join(dir, 'publish.xml');
  const xmlContent = generatePublishXml(hostname, destPath);
  writeFileSync(destPath, xmlContent, 'utf-8');

  return destPath;
}

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────

export async function wpsAddinRoutes(fastify: FastifyInstance) {
  // POST /api/wps-addin/install
  fastify.post('/wps-addin/install', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { hostname } = request.body as { hostname?: string };

    const httpPort = process.env.PORT || '5893';
    // Use provided hostname or derive from local server
    const installHostname =
      hostname || `http://localhost:${httpPort}`;

    // ── Step 1: Detect platform ──
    if (process.platform !== 'darwin' && process.platform !== 'win32') {
      return reply.code(200).send({
        code: 0,
        data: {
          result: 'script_required',
          message: '当前平台不支持自动安装，请使用页面中的手动脚本完成安装。',
          installUrl: `${installHostname}/admin/add-in-wps`,
        },
        message: '',
      });
    }

    // ── Step 2: Write publish.xml ──
    let destPath: string;
    try {
      if (process.platform === 'darwin') {
        destPath = await installWpsManifestMacOS(installHostname);
      } else {
        destPath = await installWpsManifestWindows(installHostname);
      }
    } catch (err: any) {
      return reply.code(500).send({
        code: -1,
        data: null,
        message: `WPS 插件安装失败：${err.message}`,
      });
    }

    return reply.code(200).send({
      code: 0,
      data: {
        result: 'success',
        platform: process.platform,
        publishXmlPath: destPath,
        message:
          '✅ WPS 插件安装完成！请重新启动 WPS Office，稍等片刻后将出现 Sally 工具栏。',
      },
      message: '',
    });
  });

  // GET /api/wps-addin/status — check if WPS is installed
  fastify.get('/wps-addin/status', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const installed = await detectWpsInstalled();

    return reply.code(200).send({
      code: 0,
      data: {
        platform: process.platform,
        wpsInstalled: installed,
      },
      message: '',
    });
  });
}