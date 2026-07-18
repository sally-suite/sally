import { FastifyInstance } from 'fastify';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'fs';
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
// WPS 2019+ jsplugins.xml generation
// ─────────────────────────────────────────────

/**
 * Generate jsplugins.xml content for WPS 2019+.
 * Format is different from publish.xml:
 *
 * <?xml version="1.0" encoding="UTF-8"?>
 * <plugins>
 *   <plugin>
 *     <id>wps-doc</id>
 *     <name>WPS文档插件</name>
 *     <description>WPS文档功能插件</description>
 *     <version>1.0.0</version>
 *     <url>{hostname}/wps-doc/entry/</url>
 *     <type>wps</type>
 *     <autoload>false</autoload>
 *   </plugin>
 *   ...
 * </plugins>
 */
function generateJsPluginsXml(hostname: string): string {
  const pluginEntries = WPS_ADDONS.map((addon) => {
    const nameMap: Record<string, string> = {
      'wps-doc': 'sally-doc',
      'wps-sheet': 'sally-sheet',
      'wps-slide': 'sally-slide',
    };
    const descMap: Record<string, string> = {
      'wps-doc': 'Sally WPS文档插件',
      'wps-sheet': 'Sally WPS表格插件',
      'wps-slide': 'Sally WPS演示插件',
    };
    return `  <plugin>
    <id>${addon.name}</id>
    <name>${nameMap[addon.name] || addon.name}</name>
    <description>${descMap[addon.name] || ''}</description>
    <version>1.0.0</version>
    <url>${hostname}${addon.entry}/index.html</url>
    <type>${addon.type}</type>
    <autoload>false</autoload>
  </plugin>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<plugins>
${pluginEntries.join('\n')}
</plugins>`;
}

/**
 * Generate oem.ini content for WPS 2019+.
 *
 * [Setup]
 * JSPluginsServer={hostname}/jsplugins.xml
 */
function generateOemIni(hostname: string): string {
  return `[Setup]
JSPluginsServer=${hostname}/api/wps-addin/jsplugins.xml
`;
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
// WPS 2019+ installation directories
// ─────────────────────────────────────────────

/**
 * Get the WPS installation cfgs directory on Windows (for oem.ini + jsplugins.xml).
 * Typical path: C:\Program Files (x86)\Kingsoft\WPS Office\12.0.0.xxxx\office6\cfgs\
 *
 * We try to find it via registry or common install paths.
 */
function getWpsInstallCfgsDirWindows(): string | null {
  // Common WPS installation paths
  const programFiles = [
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
    process.env['ProgramFiles'] || 'C:\\Program Files',
     'D:\\Program Files (x86)',
     'D:\\Program Files',
  ]
  console.log('')
  for (const pf of programFiles) {
    const wpsRoot = path.join(pf, 'Kingsoft', 'WPS Office');
    console.log(wpsRoot)
    if (!existsSync(wpsRoot)) continue;

    // Look for versioned subdirectories like "12.0.0.xxxx"
    const entries = readdirSync(wpsRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const cfgsDir = path.join(wpsRoot, entry.name, 'office6', 'cfgs');
      if (existsSync(cfgsDir)) {
        return cfgsDir;
      }
    }
  }

  return null;
}

/**
 * Get the WPS installation cfgs directory on macOS.
 * Typical path: /Applications/WPS Office.app/Contents/Resources/office6/cfgs/
 */
function getWpsInstallCfgsDirMacOS(): string | null {
  const candidates = [
    '/Applications/WPS Office.app/Contents/Resources/office6/cfgs',
    '/Applications/WPS Office.app/Contents/Frameworks/office6/cfgs',
  ];

  for (const dir of candidates) {
    if (existsSync(dir)) {
      return dir;
    }
  }

  return null;
}

/**
 * Get the WPS installation cfgs directory for the current platform.
 */
function getWpsInstallCfgsDir(): string | null {
  if (process.platform === 'darwin') {
    return getWpsInstallCfgsDirMacOS();
  }
  if (process.platform === 'win32') {
    return getWpsInstallCfgsDirWindows();
  }
  return null;
}

// ─────────────────────────────────────────────
// WPS manifest install (WPS 2020+)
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
// WPS 2019+ installation
// ─────────────────────────────────────────────

/**
 * Install WPS 2019+ plugin by writing oem.ini to the WPS installation cfgs directory.
 * Returns the path to the oem.ini file that was written.
 */
async function installWps2019(hostname: string): Promise<{ oemIniPath: string; cfgsDir: string }> {
  const cfgsDir = getWpsInstallCfgsDir();
  if (!cfgsDir) {
    throw new Error('未找到 WPS Office 安装目录，请确认 WPS Office 已安装。');
  }

  // Write oem.ini
  const oemIniPath = path.join(cfgsDir, 'oem.ini');
  const oemIniContent = generateOemIni(hostname);
  writeFileSync(oemIniPath, oemIniContent, 'utf-8');

  return { oemIniPath, cfgsDir };
}

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────

export async function wpsAddinRoutes(fastify: FastifyInstance) {
  // POST /api/wps-addin/install — WPS 2020+ (publish.xml)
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

  // ─────────────────────────────────────────────
  // WPS 2019+ Routes
  // ─────────────────────────────────────────────

  // GET /api/wps-addin/jsplugins-xml — return generated jsplugins.xml content
  // Supports optional ?hostname=xxx query parameter
  fastify.get('/wps-addin/jsplugins-xml', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { hostname: queryHostname } = request.query as { hostname?: string };
    const httpPort = process.env.PORT || '5893';
    const hostname = queryHostname || `http://localhost:${httpPort}`;

    const xmlContent = generateJsPluginsXml(hostname);
    const oemIniContent = generateOemIni(hostname);

    return reply.code(200).send({
      code: 0,
      data: {
        jspluginsXml: xmlContent,
        oemIni: oemIniContent,
      },
      message: '',
    });
  });

  // POST /api/wps-addin/install-wps2019 — auto-install for WPS 2019+
  fastify.post('/wps-addin/install-wps2019', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { hostname } = request.body as { hostname?: string };

    const httpPort = process.env.PORT || '5893';
    const installHostname = hostname || `http://localhost:${httpPort}`;

    // ── Step 1: Detect platform ──
    if (process.platform !== 'darwin' && process.platform !== 'win32') {
      return reply.code(200).send({
        code: 0,
        data: {
          result: 'script_required',
          message: '当前平台不支持自动安装，请使用页面中的手动脚本完成安装。',
        },
        message: '',
      });
    }

    // ── Step 2: Find WPS installation cfgs directory ──
    const cfgsDir = getWpsInstallCfgsDir();
    if (!cfgsDir) {
      return reply.code(200).send({
        code: 0,
        data: {
          result: 'script_required',
          message:
            '未找到 WPS Office 安装目录，请确认 WPS Office 已安装。您也可以使用页面中的手动脚本完成安装。',
        },
        message: '',
      });
    }

    // ── Step 3: Write oem.ini ──
    try {
      const oemIniPath = path.join(cfgsDir, 'oem.ini');
      const oemIniContent = generateOemIni(installHostname);
      writeFileSync(oemIniPath, oemIniContent, 'utf-8');

      return reply.code(200).send({
        code: 0,
        data: {
          result: 'success',
          platform: process.platform,
          oemIniPath,
          cfgsDir,
          message:
            '✅ WPS 2019+ 插件安装完成！请重新启动 WPS Office，稍等片刻后将出现 Sally 工具栏。',
        },
        message: '',
      });
    } catch (err: any) {
      return reply.code(500).send({
        code: -1,
        data: null,
        message: `WPS 2019+ 插件安装失败：${err.message}`,
      });
    }
  });

  // GET /api/wps-addin/jsplugins.xml — serve jsplugins.xml as raw XML (for WPS 2019+ JSPluginsServer)
  fastify.get('/wps-addin/jsplugins.xml', async (request, reply) => {
    const { hostname: queryHostname } = request.query as { hostname?: string };
    const httpPort = process.env.PORT || '5893';
    const hostname = queryHostname || `http://localhost:${httpPort}`;

    const xmlContent = generateJsPluginsXml(hostname);

    reply.header('Content-Type', 'application/xml; charset=utf-8');
    return reply.send(xmlContent);
  });
}
