import { FastifyInstance } from 'fastify';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { createWriteStream, existsSync, mkdirSync, copyFileSync, unlinkSync, writeFileSync, readFileSync } from 'fs';
import { get } from 'https';
import { request as httpRequest } from 'http';
import { randomUUID } from 'crypto';
import path from 'path';
import os from 'os';
import { getLang, t } from '../locales/office-addin';
import Config from '../models/config';

const execAsync = promisify(exec);

// ─────────────────────────────────────────────
// Platform-specific constants
// ─────────────────────────────────────────────

/** Office app identifiers (macOS bundle IDs / Windows friendly names) */
const OFFICE_APPS = {
  darwin: ['com.microsoft.Word', 'com.microsoft.Excel', 'com.microsoft.Powerpoint', 'com.microsoft.Outlook'],
  win32: ['Word', 'Excel', 'PowerPoint', 'Outlook'],
};

/** Allowed URL patterns — only localhost HTTP downloads for cert/manifest */
const ALLOWED_URL_PREFIXES = ['http://localhost:', 'http://127.0.0.1:'];

function isAllowedUrl(url: string): boolean {
  return ALLOWED_URL_PREFIXES.some((prefix) => url.startsWith(prefix));
}

// ─────────────────────────────────────────────
// File download
// ─────────────────────────────────────────────

function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isAllowedUrl(url)) {
      return reject(new Error(`URL not allowed (must be localhost HTTP): ${url}`));
    }
    const file = createWriteStream(dest);
    const useHttp = url.startsWith('http://');
    const requester = useHttp ? httpRequest : get;

    const req = requester(url, (res) => {
      if (res.statusCode !== 200) {
        file.close();
        try { unlinkSync(dest); } catch { /* ignore */ }
        return reject(new Error(`Download failed with status ${res.statusCode}`));
      }
      res.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    });

    req.on('error', (err) => {
      file.close();
      try { unlinkSync(dest); } catch { /* ignore */ }
      reject(err);
    });
    req.end();
  });
}

// ─────────────────────────────────────────────
// Certificate installation
// ─────────────────────────────────────────────

/**
 * Result of macOS certificate installation.
 */
interface InstallCertMacOSResult {
  method: 'osascript' | 'terminal_fallback' | 'already_installed';
  /** Whether the cert is confirmed installed (only true for osascript method). */
  confirmed: boolean;
}

/**
 * macOS: Install cert via osascript (native auth dialog, supports Touch ID).
 */
async function installCertMacOS(certPath: string, certAlreadyInstalled: boolean): Promise<InstallCertMacOSResult> {
  if (certAlreadyInstalled) {
    return { method: 'already_installed', confirmed: true };
  }

  const command = `security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${certPath}"`;

  // Attempt 1: osascript (auth dialog, Touch ID support, may fail on headless)
  try {
    const script = `do shell script "${command.replace(/"/g, '\\"')}" with administrator privileges`;
    const { stderr } = await execAsync(`osascript -e ${JSON.stringify(script)}`);
    if (stderr && !stderr.trim().startsWith('password:')) {
      throw new Error(stderr);
    }
    return { method: 'osascript', confirmed: true };
  } catch (err: any) {
    if (!err.message?.includes('no user interaction was possible')) {
      throw err;
    }
  }

  // Attempt 2: Write a helper script and open Terminal.app
  const scriptPath = path.join(os.tmpdir(), `install-cert-${Date.now()}.sh`);
  const scriptContent = `#!/bin/bash
# Install root certificate for Office add-in development
echo "请输入密码以安装根证书…"
${command}
if [ $? -eq 0 ]; then
  echo ""
  echo "✅ 证书安装成功！你可以关闭此窗口。"
else
  echo ""
  echo "❌ 证书安装失败。请重试或联系管理员。"
fi
echo ""
echo "按回车键关闭此窗口…"
read -r
`;
  writeFileSync(scriptPath, scriptContent, { mode: 0o755 });

  return new Promise<InstallCertMacOSResult>((resolve, reject) => {
    const child = spawn('open', ['-a', 'Terminal', scriptPath], {
      stdio: 'ignore',
      detached: true,
    });

    child.on('error', (err) => {
      reject(new Error(`打开 Terminal 失败: ${err.message}`));
    });

    child.on('spawn', () => {
      resolve({ method: 'terminal_fallback', confirmed: false });
    });

    setTimeout(() => resolve({ method: 'terminal_fallback', confirmed: false }), 3_000);
  });
}

/**
 * macOS: Check if cert already in System keychain (by SHA1 fingerprint).
 */
async function isCertInstalledMacOS(certPath: string): Promise<boolean> {
  try {
    const { stdout: hash } = await execAsync(
      `openssl x509 -in "${certPath}" -noout -sha1 -fingerprint 2>/dev/null | cut -d= -f2`
    );
    if (!hash.trim()) return false;
    const { stdout } = await execAsync(
      `security find-certificate -a -Z /Library/Keychains/System.keychain 2>/dev/null | grep -i "${hash.trim()}"`
    );
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * Windows: Install cert via PowerShell UAC elevation.
 *
 * We write a temporary .ps1 script to disk and run it elevated via Start-Process,
 * which avoids all quoting/escaping issues with inline -Command strings.
 */
async function installCertWindows(certPath: string, catalogDir: string): Promise<void> {
  const shareName = OFFICE_SHARE_NAME;

  // Write a temp ps1 script — no quoting issues since paths go directly into the file
  const scriptPath = path.join(os.tmpdir(), `install-addin-${Date.now()}.ps1`);
  const scriptContent = [
    `# Install root certificate`,
    `certutil -addstore Root "${certPath}"`,
    ``,
    `# Ensure the shared directory exists and grant everyone full access`,
    `New-Item -ItemType Directory -Force -Path "${catalogDir}" | Out-Null`,
    `icacls "${catalogDir}" /grant Everyone:(OI)(CI)F /t /q 2>&1 | Out-Null`,
    ``,
    `# Delete old share (if any) and recreate pointing to the correct directory`,
    `cmd /c "net share ${shareName} /delete /y" 2>&1 | Out-Null`,
    `cmd /c "net share ${shareName}=${catalogDir} /grant:everyone,read"`,
  ].join('\r\n');
  writeFileSync(scriptPath, scriptContent, { encoding: 'utf8' });

  try {
    const { stderr } = await execAsync(
      `powershell -NoProfile -Command "Start-Process powershell -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','${scriptPath}' -Verb RunAs -Wait"`
    );
    if (stderr && !/uac|access is denied|requesting elevation/i.test(stderr)) {
      throw new Error(stderr);
    }
  } finally {
    try { unlinkSync(scriptPath); } catch { /* ignore */ }
  }
}

/**
 * Windows: Check if cert already in Trusted Root store.
 */
async function isCertInstalledWindows(certPath: string): Promise<boolean> {
  try {
    const { stdout: thumbprint } = await execAsync(
      `certutil -dump "${certPath}" 2>&1 | findstr /i "Cert Hash(sha1)"`
    );
    if (!thumbprint.trim()) return false;

    const hex = thumbprint
      .replace(/.*Cert Hash\(sha1\):\s*/i, '')
      .replace(/\s+/g, '')
      .toLowerCase();
    if (!hex) return false;

    const { stdout: result } = await execAsync(
      `certutil -verifystore Root ${hex} 2>&1 | findstr /i "Cert Hash(sha1):"`
    );
    return result.trim().length > 0;
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────
// Office detection & manifest registration
// ─────────────────────────────────────────────

/** Get Office WEF directories on macOS */
function getOfficeWefDirsMacOS(): string[] {
  const home = os.homedir();
  return OFFICE_APPS.darwin.map((appId) =>
    path.join(home, 'Library', 'Containers', appId, 'Data', 'Documents', 'wef')
  );
}

/** Check if a macOS Office app container exists */
function officeAppExistsMacOS(wefDir: string): boolean {
  const containerDir = path.dirname(path.dirname(path.dirname(wefDir)));
  return existsSync(containerDir);
}

/**
 * Get Office version from Windows registry.
 * Finds the highest version key under HKCU\Software\Microsoft\Office.
 */
async function getOfficeVersionWindows(): Promise<string | null> {
  try {
    const { stdout } = await execAsync(
      `reg query HKCU\\Software\\Microsoft\\Office 2>&1 | findstr /r "HKEY.*\\\\[0-9][0-9]*\\.[0-9]" 2>&1`
    );
    const versions = stdout
      .split('\n')
      .map((line) => line.trim().match(/\\(\d+\.\d+)$/)?.[1])
      .filter(Boolean)
      .map(Number)
      .filter((v) => v >= 14); // Office 2010+ = 14.0
    if (versions.length === 0) return null;
    return Math.max(...versions).toFixed(1);
  } catch {
    return null;
  }
}

/**
 * Windows: Get the catalog directory where manifests are stored.
 * This is a user-writable directory that Office will read from as a Trusted Catalog.
 */
/** Local directory where manifest XML files are stored */
function getOfficeCatalogDirWindows(): string {
  return 'C:\\OfficeAddins';
}

/** UNC share name used to expose the catalog directory to Office */
const OFFICE_SHARE_NAME = 'OfficeAddins';

/**
 * UNC path Office uses to reach the catalog: \\<computername>\OfficeAddins
 */
function getOfficeUncPath(): string {
  return `\\\\${os.hostname()}\\${OFFICE_SHARE_NAME}`;
}

/**
 * Windows: Check if the catalog UNC path is already registered as a Trusted Catalog.
 * Returns the GUID subkey name if found, null otherwise.
 * Checks both the UNC path and the local path (for legacy entries).
 */
async function findRegisteredCatalogGuid(version: string, urlToMatch: string): Promise<string | null> {
  try {
    const regBase = `HKCU\\Software\\Microsoft\\Office\\${version}\\WEF\\TrustedCatalogs`;
    const { stdout } = await execAsync(`reg query "${regBase}" /s 2>&1`);
    const normalize = (p: string) => p.toLowerCase().replace(/[/\\]+$/, '').trim();
    const target = normalize(urlToMatch);

    let currentGuid: string | null = null;
    for (const line of stdout.split('\n')) {
      const trimmed = line.trim();
      const guidMatch = trimmed.match(/\\(\{[0-9A-Fa-f-]+\})$/);
      if (guidMatch) {
        currentGuid = guidMatch[1];
        continue;
      }
      if (currentGuid && trimmed.toLowerCase().startsWith('url') && normalize(trimmed).includes(target)) {
        return currentGuid;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Windows: Remove any legacy invalid values directly under TrustedCatalogs parent key.
 * These are REG_DWORD or REG_SZ values hanging directly off the parent key (not subkeys),
 * which were written by earlier buggy versions of this code and cause Office to skip
 * parsing the entire TrustedCatalogs key.
 */
async function cleanupLegacyRegistryValues(version: string): Promise<void> {
  const regBase = `HKCU\\Software\\Microsoft\\Office\\${version}\\WEF\\TrustedCatalogs`;
  try {
    const { stdout } = await execAsync(`reg query "${regBase}" 2>&1`);
    for (const line of stdout.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('HKEY')) continue;
      if (trimmed.includes('REG_DWORD') || trimmed.includes('REG_SZ')) {
        const valueName = trimmed.split(/\s{2,}/)[0].trim();
        if (valueName) {
          await execAsync(`reg delete "${regBase}" /v "${valueName}" /f 2>&1`).catch(() => { /* ignore */ });
        }
      }
    }
  } catch { /* ignore */ }
}

/**
 * Windows: Register manifest via local file share (UNC path).
 *
 * Office 365 / Store version requires a UNC share path (\\\\<hostname>\\ShareName),
 * not a local filesystem path, in the Trusted Catalogs UI and registry.
 *
 * Steps:
 * 1. Copy manifest XML to catalogDir.
 * 2. Clean up legacy invalid registry values.
 * 3. Register UNC path as a TrustedCatalog with Flags=3
 *    (show in menu). If already registered, ensure Flags=3.
 */
async function registerManifestWindows(manifestPath: string, addinName: string): Promise<{ localDir: string; uncPath: string }> {
  const version = await getOfficeVersionWindows();
  const catalogDir = getOfficeCatalogDirWindows();
  const uncPath = getOfficeUncPath();

  // 1. Copy manifest to local directory
  mkdirSync(catalogDir, { recursive: true });
  const destManifest = path.join(catalogDir, `${addinName}.xml`);
  copyFileSync(manifestPath, destManifest);

  if (!version) return { localDir: catalogDir, uncPath };

  // 2. Clean up legacy invalid registry values
  await cleanupLegacyRegistryValues(version);

  // 3. Register UNC path as TrustedCatalog, or update Flags if already registered
  const existingGuid = await findRegisteredCatalogGuid(version, uncPath);

  if (existingGuid) {
    const regBase = `HKCU\\Software\\Microsoft\\Office\\${version}\\WEF\\TrustedCatalogs\\${existingGuid}`;
    await execAsync(`reg add "${regBase}" /v "Flags" /t REG_DWORD /d 3 /f`);
  } else {
    const guid = `{${randomUUID().toUpperCase()}}`;
    const regBase = `HKCU\\Software\\Microsoft\\Office\\${version}\\WEF\\TrustedCatalogs\\${guid}`;
    await execAsync(`reg add "${regBase}" /v "Id"    /t REG_SZ    /d "${guid}"   /f`);
    await execAsync(`reg add "${regBase}" /v "Url"   /t REG_SZ    /d "${uncPath}" /f`);
    await execAsync(`reg add "${regBase}" /v "Flags" /t REG_DWORD /d 3            /f`);
  }

  return { localDir: catalogDir, uncPath };
}

/**
 * Windows: Unregister manifest — remove manifest file, file share, and registry entry.
 */
async function unregisterManifestWindows(addinName: string): Promise<void> {
  const version = await getOfficeVersionWindows();
  const catalogDir = getOfficeCatalogDirWindows();
  const uncPath = getOfficeUncPath();

  // Remove manifest file
  try { unlinkSync(path.join(catalogDir, `${addinName}.xml`)); } catch { /* ignore */ }

  if (!version) return;

  // Remove registry GUID subkey (check both UNC and local path for legacy entries)
  for (const urlToCheck of [uncPath, catalogDir]) {
    const guid = await findRegisteredCatalogGuid(version, urlToCheck);
    if (guid) {
      const regBase = `HKCU\\Software\\Microsoft\\Office\\${version}\\WEF\\TrustedCatalogs\\${guid}`;
      await execAsync(`reg delete "${regBase}" /f 2>&1`).catch(() => { /* ignore */ });
    }
  }
}

/**
 * macOS: Unregister manifest by removing it from all Office app wef/ directories.
 */
async function unregisterManifestMacOS(addinName: string): Promise<void> {
  const wefDirs = getOfficeWefDirsMacOS();
  for (const dir of wefDirs) {
    const manifestPath = path.join(dir, `${addinName}.xml`);
    try { unlinkSync(manifestPath); } catch { /* ignore */ }
  }
}

/** Register manifest on macOS: copy to each Office app's wef/ */
async function registerManifestMacOS(manifestPath: string): Promise<string[]> {
  const wefDirs = getOfficeWefDirsMacOS();
  const registered: string[] = [];

  for (const dir of wefDirs) {
    if (!officeAppExistsMacOS(dir)) continue;
    mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, path.basename(manifestPath));
    copyFileSync(manifestPath, dest);
    registered.push(dir);
  }

  return registered;
}

/** Check if any Office apps are installed */
async function detectOfficeApps(): Promise<string[]> {
  if (process.platform === 'darwin') {
    const wefDirs = getOfficeWefDirsMacOS();
    return OFFICE_APPS.darwin.filter((_, i) => officeAppExistsMacOS(wefDirs[i]));
  }

  if (process.platform === 'win32') {
    const version = await getOfficeVersionWindows();
    if (!version) return [];
    return [...OFFICE_APPS.win32];
  }

  return [];
}

// ─────────────────────────────────────────────
// Port helpers
// ─────────────────────────────────────────────

/** Get the active HTTP port (from env or default) */
function getHttpPort(): string {
  return process.env.PORT || '5893';
}

/**
 * Resolve the https runtime base for embed-in-manifest/script addresses.
 * Priority: DOMAIN_NAME env (https) → request Host upgraded to https → https://localhost
 */
function resolveHttpsBase(request: { headers: { host?: string } }): string {
  const domainName = (process.env.DOMAIN_NAME || '').trim().replace(/\/+$/, '');
  if (domainName.toLowerCase().startsWith('https://')) {
    return domainName;
  }
  const hostHeader = (request.headers.host || '').split(',')[0].trim();
  const host = hostHeader.replace(/:\d+$/, '') || 'localhost';
  return `https://${host}`;
}

/** Read an addin-scripts template the same way the manifest route probes candidates */
function readAddinScriptTemplate(fileName: string): string {
  const candidates = [
    path.resolve(__dirname, '../public/addin-scripts', fileName),
    path.resolve(__dirname, '../../public/addin-scripts', fileName),
    path.resolve(process.cwd(), 'public/addin-scripts', fileName),
  ];
  const templatePath = candidates.find((p) => existsSync(p)) ?? candidates[0];
  return readFileSync(templatePath, 'utf-8');
}

/**
 * Strip characters that could break out of the quoted shell/PowerShell strings
 * the sanitized value is embedded into.
 */
function sanitizeScriptParam(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/["'`$\\\r\n]/g, '').trim();
}

/** Accept only well-formed http(s) URLs for script-embedded addresses. */
function sanitizeScriptUrl(raw: unknown): string {
  const v = sanitizeScriptParam(raw);
  return /^https?:\/\//i.test(v) ? v : '';
}

/**
 * Pick the script language: explicit ?lang= first, then the request's
 * Accept-Language header; defaults to English.
 */
function resolveScriptLang(request: any): 'zh' | 'en' {
  const q = sanitizeScriptParam((request.query || {}).lang).toLowerCase();
  if (q.startsWith('zh')) return 'zh';
  if (q.startsWith('en')) return 'en';
  const accept = String(request.headers['accept-language'] || '').toLowerCase();
  return accept
    .split(',')
    .some((part) => part.trim().startsWith('zh'))
    ? 'zh'
    : 'en';
}

/**
 * Resolve name/manifest/base for the install-script routes:
 * query params first, then server-derived defaults from the request host.
 */
async function resolveInstallScriptParams(request: any): Promise<{
  addinName: string;
  manifestUrl: string;
  httpsBase: string;
}> {
  const query = (request.query || {}) as Record<string, string>;

  let addinName = sanitizeScriptParam(query.name);
  if (!addinName) {
    try {
      const row = await Config.findOne({ where: { name: 'site_name' } });
      addinName = row?.value?.trim() || 'SallySuite';
    } catch {
      addinName = 'SallySuite';
    }
  }

  const hostHeader = (request.headers.host || '').split(',')[0].trim() || 'localhost';
  const manifestUrl =
    sanitizeScriptUrl(query.manifest) || `http://${hostHeader}/api/manifest/office-addin.xml`;
  const httpsBase = sanitizeScriptUrl(query.base) || resolveHttpsBase(request);

  return { addinName, manifestUrl, httpsBase };
}

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────

export async function officeAddinRoutes(fastify: FastifyInstance) {
  // GET /manifest/office-addin.xml — serve manifest with {hostname} replaced
  fastify.get('/manifest/office-addin.xml', async (request, reply) => {
    // Office add-ins REQUIRE https, so the manifest must always embed https
    // runtime URLs (the download channel itself may stay http).
    const hostname = resolveHttpsBase(request);

    // `__dirname` differs between dev (src/routes), the esbuild bundle
    // (dist/bundle.js) and a tsc build (dist/routes), so probe candidates
    // the same way onlyoffice-addin.ts does.
    const candidates = [
      // Bundle: dist/bundle.js -> ../public = server/public
      path.resolve(__dirname, '../public/manifest/office-addin.xml'),
      // Dev via tsx: src/routes/office-addin.ts -> ../../public = server/public
      path.resolve(__dirname, '../../public/manifest/office-addin.xml'),
      // Process started from server/ root
      path.resolve(process.cwd(), 'public/manifest/office-addin.xml'),
    ];
    const templatePath = candidates.find((p) => existsSync(p)) ?? candidates[0];
    let content = readFileSync(templatePath, 'utf-8');
    content = content.replace(/\{hostname\}/g, hostname);

    // Replace {site_name} from the site config table (admin-configurable),
    // falling back to the same default as the public site config endpoint.
    let siteName = 'Sally Enterprise';
    try {
      const row = await Config.findOne({ where: { name: 'site_name' } });
      if (row?.value?.trim()) {
        siteName = row.value.trim();
      }
    } catch { /* fall back to default on DB errors */ }
    content = content.replace(/\{site_name\}/g, siteName);

    reply.type('application/xml').send(content);
  });

  // GET /api/office-addin/install-script/macos.sh — generated one-liner install script.
  // Query params (?lang=&name=&manifest=&base=) override defaults derived from
  // the request; a shell one-liner (curl | sudo bash) fetches this without any auth.
  fastify.get('/office-addin/install-script/macos.sh', async (request, reply) => {
    const { addinName, manifestUrl, httpsBase } = await resolveInstallScriptParams(request);
    const lang = resolveScriptLang(request);
    const content = readAddinScriptTemplate(`install-office-macos.${lang}.sh`)
      .replace(/__ADDIN_NAME__/g, addinName)
      .replace(/__MANIFEST_URL__/g, manifestUrl)
      .replace(/__HTTPS_BASE__/g, httpsBase);
    reply.type('text/x-shellscript; charset=utf-8').send(content);
  });

  // GET /api/office-addin/install-script/windows.ps1 — same, for irm | iex
  fastify.get('/office-addin/install-script/windows.ps1', async (request, reply) => {
    const { addinName, manifestUrl, httpsBase } = await resolveInstallScriptParams(request);
    const lang = resolveScriptLang(request);
    const content = readAddinScriptTemplate(`install-office-windows.${lang}.ps1`)
      .replace(/__ADDIN_NAME__/g, addinName)
      .replace(/__MANIFEST_URL__/g, manifestUrl)
      .replace(/__HTTPS_BASE__/g, httpsBase);
    reply.type('text/plain; charset=utf-8').send(content);
  });

  // POST /api/office-addin/install
  fastify.post('/office-addin/install', async (request, reply) => {
    const email = request.userEmail;
    const lang = getLang(request);
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: t('unauthorized', lang) });
    }

    const httpPort = getHttpPort();
    const certUrl = `http://localhost:${httpPort}/certificates/rootCA.crt`;
    const manifestUrl = `http://localhost:${httpPort}/api/manifest/office-addin.xml`;
    const addinName = 'SallySuite';

    const tmpDir = os.tmpdir();
    const certFileName = `rootCA-${Date.now()}.crt`;
    const manifestFileName = `manifest-${Date.now()}.xml`;
    const certPath = path.join(tmpDir, certFileName);
    const manifestPath = path.join(tmpDir, manifestFileName);

    // ── Step 1: Download certificate ──
    try {
      await downloadFile(certUrl, certPath);
    } catch (err: any) {
      return reply.code(400).send({
        code: -1,
        data: null,
        message: t('cert_download_failed', lang, { error: err.message }),
      });
    }

    // ── Step 2: Install certificate ──
    let certAlreadyInstalled = false;
    let installResult: { method: string; confirmed: boolean } | null = null;

    if (process.platform === 'darwin') {
      certAlreadyInstalled = await isCertInstalledMacOS(certPath);
      try {
        installResult = await installCertMacOS(certPath, certAlreadyInstalled);
      } catch (err: any) {
        return reply.code(400).send({
          code: -1,
          data: null,
          message: t('cert_install_failed', lang, { error: err.message || 'user cancelled or auth failed' }),
        });
      }
    } else if (process.platform === 'win32') {
      certAlreadyInstalled = await isCertInstalledWindows(certPath);
      try {
        await installCertWindows(certPath, getOfficeCatalogDirWindows());
        installResult = certAlreadyInstalled
          ? { method: 'already_installed', confirmed: true }
          : { method: 'windows_uac', confirmed: true };
      } catch (err: any) {
        return reply.code(400).send({
          code: -1,
          data: null,
          message: t('cert_install_failed', lang, { error: err.message || 'user cancelled or auth failed' }),
        });
      }
    } else {
      return reply.code(200).send({
        code: 0,
        data: {
          result: 'script_required',
          message: t('platform_unsupported', lang),
          scripts: {
            windows: `# Run PowerShell as Administrator:\n.\\install-addin-windows.ps1`,
            macos: `sudo bash install-addin-macos.sh`,
          },
        },
        message: '',
      });
    }

    // ── Step 3: Download manifest ──
    try {
      await downloadFile(manifestUrl, manifestPath);
    } catch (err: any) {
      return reply.code(400).send({
        code: -1,
        data: null,
        message: t('manifest_download_failed', lang, { error: err.message }),
      });
    }

    // ── Step 4: Register manifest ──
    let registeredDirs: string[] = [];
    let uncPath: string | null = null;
    try {
      if (process.platform === 'darwin') {
        registeredDirs = await registerManifestMacOS(manifestPath);
      } else if (process.platform === 'win32') {
        const result = await registerManifestWindows(manifestPath, addinName);
        registeredDirs = [result.localDir];
        uncPath = result.uncPath;
      }
    } catch (err: any) {
      try { unlinkSync(certPath); } catch { /* ignore */ }
      try { unlinkSync(manifestPath); } catch { /* ignore */ }
      return reply.code(500).send({
        code: -1,
        data: null,
        message: t('manifest_register_failed', lang, { error: err.message }),
      });
    }

    // Clean up temp files
    try { unlinkSync(certPath); } catch { /* ignore */ }
    try { unlinkSync(manifestPath); } catch { /* ignore */ }

    const registeredCount = registeredDirs.length;

    // Construct cert status message
    let certStatus: string;
    let certMessage: string;
    if (installResult?.method === 'already_installed') {
      certStatus = t('cert_already_installed', lang);
      certMessage = '';
    } else if (installResult?.method === 'osascript') {
      certStatus = t('cert_installed', lang);
      certMessage = '';
    } else if (installResult?.method === 'terminal_fallback') {
      certStatus = t('cert_installing', lang);
      certMessage = t('terminal_fallback_msg', lang);
    } else if (installResult?.method === 'windows_uac') {
      certStatus = t('cert_installed', lang);
      certMessage = '';
    } else {
      certStatus = t('cert_unknown', lang);
      certMessage = '';
    }

    // On Windows, Office requires a UNC share path.
    const manualSteps = uncPath
      ? [
          t('manual_steps_header', lang),
          '1. ' + t('manual_step_1', lang),
          '2. ' + t('manual_step_2', lang),
          '3. ' + t('manual_step_3', lang),
          '4. ' + t('manual_step_4', lang),
          '5. ' + t('manual_step_5', lang),
          `   ${uncPath}`,
          '6. ' + t('manual_step_6', lang),
          '7. ' + t('manual_step_7', lang),
          '8. ' + t('manual_step_8_fn', lang, { addinName }),
        ].join('\n')
      : null;

    const usageHint = process.platform === 'darwin'
      ? t('usage_hint_mac', lang)
      : t('usage_hint_win_fn', lang, { addinName });

    // Build the summary message
    const summaryParts: string[] = [];
    summaryParts.push(t('install_header', lang));
    summaryParts.push('- ' + t('install_cert_line', lang, { certStatus }));
    if (uncPath) {
      summaryParts.push('- ' + t('install_share_line', lang, { uncPath }));
    }
    if (certMessage) {
      summaryParts.push('');
      summaryParts.push(certMessage);
    }
    summaryParts.push('');
    summaryParts.push(usageHint);

    const summaryMessage = summaryParts.join('\n');

    return reply.code(200).send({
      code: 0,
      data: {
        result: 'success',
        addinName,
        platform: process.platform,
        certStatus,
        installMethod: installResult?.method || 'unknown',
        manifestRegisteredDirs: registeredDirs,
        registeredAppCount: registeredCount,
        uncPath,
        manualSteps,
        message: registeredCount > 0
          ? summaryMessage
          : t('install_no_office', lang) + (certMessage ? '\n\n' + certMessage : ''),
      },
      message: '',
    });
  });

  // POST /api/office-addin/uninstall
  fastify.post('/office-addin/uninstall', async (request, reply) => {
    const email = request.userEmail;
    const lang = getLang(request);
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: t('unauthorized', lang) });
    }

    const addinName = 'MyOfficeAddin';

    try {
      if (process.platform === 'darwin') {
        await unregisterManifestMacOS(addinName);
      } else if (process.platform === 'win32') {
        await unregisterManifestWindows(addinName);
      } else {
        return reply.code(200).send({
          code: 0,
          data: { result: 'unsupported', message: t('uninstall_unsupported', lang) },
          message: '',
        });
      }
    } catch (err: any) {
      return reply.code(500).send({
        code: -1,
        data: null,
        message: t('uninstall_failed', lang, { error: err.message }),
      });
    }

    const hint = process.platform === 'darwin'
      ? t('uninstall_hint_mac', lang)
      : t('uninstall_hint_win', lang);

    return reply.code(200).send({
      code: 0,
      data: {
        result: 'success',
        message: t('uninstall_success', lang) + hint,
      },
      message: '',
    });
  });

  // GET /api/office-addin/status — check if Office apps are installed
  fastify.get('/office-addin/status', async (request, reply) => {
    const email = request.userEmail;
    const lang = getLang(request);
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: t('unauthorized', lang) });
    }

    const apps = await detectOfficeApps();

    return reply.code(200).send({
      code: 0,
      data: {
        platform: process.platform,
        officeApps: apps,
        hasOffice: apps.length > 0,
      },
      message: '',
    });
  });
}