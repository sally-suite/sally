import { FastifyInstance } from 'fastify';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { createWriteStream, existsSync, mkdirSync, copyFileSync, unlinkSync, writeFileSync, readFileSync } from 'fs';
import { get } from 'https';
import { request as httpRequest } from 'http';
import path from 'path';
import os from 'os';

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
 * Works from any process, no TTY required.
 *
 * If the trust-settings GUI dialog cannot be displayed (e.g. non-interactive
 * context), falls back to opening Terminal.app with a temporary script that
 * provides a proper Aqua session for the interactive security prompt.
 *
 * Returns a result indicating the method used and whether installation is
 * confirmed (osascript) or pending user action in Terminal (fallback).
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
    return { method: 'osascript', confirmed: true }; // success
  } catch (err: any) {
    // If the error is *not* about user interaction being impossible, re-throw
    if (!err.message?.includes('no user interaction was possible')) {
      throw err;
    }
    // Fall through to fallback
  }

  // Attempt 2: Write a helper script and open Terminal.app
  // Terminal.app provides a proper GUI session where the security trust dialog
  // can be displayed and the user can interact with it.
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

  // Open Terminal.app and run the script
  return new Promise<InstallCertMacOSResult>((resolve, reject) => {
    const child = spawn('open', ['-a', 'Terminal', scriptPath], {
      stdio: 'ignore',
      detached: true,
    });

    child.on('error', (err) => {
      reject(new Error(`打开 Terminal 失败: ${err.message}`));
    });

    // Resolve immediately after launching Terminal — cert install is async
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
 * Triggers a UAC dialog — user clicks Yes to proceed.
 *
 * We use `Start-Process powershell -Verb RunAs` to spawn an elevated PowerShell,
 * which then runs `certutil -addstore Root <certPath>`.
 * The inner `-Wait` ensures the elevated process completes before we continue.
 */
async function installCertWindows(certPath: string): Promise<void> {
  // Use single PowerShell elevation: launch an elevated process that runs certutil
  const psCmd = `certutil -addstore Root "${certPath}"`;
  const { stderr } = await execAsync(
    `powershell -NoProfile -Command "Start-Process powershell -ArgumentList '-NoProfile','-Command','${psCmd}' -Verb RunAs -Wait"`
  );

  // Ignore expected UAC-related stderr noise
  if (stderr && !/uac|access is denied|requesting elevation/i.test(stderr)) {
    throw new Error(stderr);
  }
}

/**
 * Windows: Check if cert already in Trusted Root store.
 * certutil -verifystore Root <thumbprint> returns error if not found.
 */
async function isCertInstalledWindows(certPath: string): Promise<boolean> {
  try {
    // Extract SHA1 thumbprint from the cert file
    const { stdout: thumbprint } = await execAsync(
      `certutil -dump "${certPath}" 2>&1 | findstr /i "Cert Hash(sha1)"`
    );
    if (!thumbprint.trim()) return false;

    // Extract hex string: "Cert Hash(sha1): a1 b2 c3 ..." → "a1b2c3..."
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

/** Get Office WEF directory on Windows for a given version */
function getOfficeWefDirWindows(version: string): string {
  return path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'Microsoft',
    'Office',
    version,
    'WEF'
  );
}

/**
 * Register manifest on Windows: copy to AppData + write HKCU registry.
 */
async function registerManifestWindows(manifestPath: string, addinName: string): Promise<string[]> {
  const version = await getOfficeVersionWindows();
  if (!version) return [];

  const wefDir = getOfficeWefDirWindows(version);
  mkdirSync(wefDir, { recursive: true });

  // Copy manifest
  const destManifest = path.join(wefDir, `${addinName}.xml`);
  copyFileSync(manifestPath, destManifest);

  // Write registry entry (HKCU, no elevation needed)
  const regKey = `HKCU\\Software\\Microsoft\\Office\\${version}\\WEF\\TrustedCatalogs`;
  const regValueName = `${addinName}_${Date.now()}`;
  await execAsync(
    `reg add "${regKey}" /v "${regValueName}" /t REG_DWORD /d 0 /f 2>&1`
  );

  return [wefDir];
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
    // Office is considered installed if registry key exists
    return [...OFFICE_APPS.win32]; // On Windows, if version detected, apps are likely installed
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

/** Get the active HTTPS port (from env or default) */
function getHttpsPort(): string {
  return process.env.HTTPS_PORT || String(parseInt(getHttpPort(), 10) + 1);
}

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────

export async function officeAddinRoutes(fastify: FastifyInstance) {
  // GET /manifest/office-addin.xml — serve manifest with {hostname} replaced
  // Note: registered under "/api" prefix from routes/index.ts → accessible at /api/manifest/office-addin.xml
  // This avoids conflict with fastify-static which serves /manifest/ as a static file.
  fastify.get('/manifest/office-addin.xml', async (request, reply) => {
    const httpsPort = getHttpsPort();
    const hostname = `https://localhost:${httpsPort}`;

    const templatePath = path.resolve(__dirname, '../../public/manifest/office-addin.xml');
    let content = readFileSync(templatePath, 'utf-8');
    console.log(content);
    content = content.replace(/\{hostname\}/g, hostname);

    reply.type('application/xml').send(content);
  });

  // POST /api/office-addin/install
  fastify.post('/office-addin/install', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const httpPort = getHttpPort();
    const {
      certUrl = `http://localhost:${httpPort}/certificates/rootCA.crt`,
      // Use /api/manifest/... to hit the dynamic route (with {hostname} replaced)
      // rather than the static file at /manifest/...
      manifestUrl = `http://localhost:${httpPort}/api/manifest/office-addin.xml`,
      addinName = 'MyOfficeAddin',
    } = request.body as any;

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
        message: `下载证书失败：${err.message}`,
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
          message: `证书安装失败：${err.message || '用户取消或认证失败'}`,
        });
      }
    } else if (process.platform === 'win32') {
      certAlreadyInstalled = await isCertInstalledWindows(certPath);
      if (!certAlreadyInstalled) {
        try {
          await installCertWindows(certPath);
          installResult = { method: 'windows_uac', confirmed: true };
        } catch (err: any) {
          return reply.code(400).send({
            code: -1,
            data: null,
            message: `证书安装失败：${err.message || '用户取消或认证失败'}`,
          });
        }
      } else {
        installResult = { method: 'already_installed', confirmed: true };
      }
    } else {
      return reply.code(200).send({
        code: 0,
        data: {
          result: 'script_required',
          message: '当前平台不支持自动安装证书，请使用生成的脚本手动安装。',
          scripts: {
            windows: `# 以管理员身份运行 PowerShell：
.\install-addin-windows.ps1`,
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
        message: `下载 manifest 失败：${err.message}`,
      });
    }

    // ── Step 4: Register manifest ──
    let registeredDirs: string[] = [];
    try {
      if (process.platform === 'darwin') {
        registeredDirs = await registerManifestMacOS(manifestPath);
      } else if (process.platform === 'win32') {
        registeredDirs = await registerManifestWindows(manifestPath, addinName);
      }
    } catch (err: any) {
      // Clean up and return error
      try { unlinkSync(certPath); } catch { /* ignore */ }
      try { unlinkSync(manifestPath); } catch { /* ignore */ }
      return reply.code(500).send({
        code: -1,
        data: null,
        message: `注册 manifest 失败：${err.message}`,
      });
    }

    // Clean up temp files
    try { unlinkSync(certPath); } catch { /* ignore */ }
    try { unlinkSync(manifestPath); } catch { /* ignore */ }

    const registeredCount = registeredDirs.length;
    const usageHint = process.platform === 'darwin'
      ? '重启 Office 应用后，插入 → 开发人员加载项'
      : '重启 Office 应用后，插入 → 我的加载项 → 共享文件夹';

    // Construct cert status message based on method used
    let certStatus: string;
    let certMessage: string;
    if (installResult?.method === 'already_installed') {
      certStatus = '已存在（跳过）';
      certMessage = '';
    } else if (installResult?.method === 'osascript') {
      certStatus = '已安装';
      certMessage = '';
    } else if (installResult?.method === 'terminal_fallback') {
      certStatus = '正在安装';
      certMessage = '已打开终端窗口，请在终端中输入密码完成证书安装。';
    } else if (installResult?.method === 'windows_uac') {
      certStatus = '已安装';
      certMessage = '';
    } else {
      certStatus = '未知';
      certMessage = '';
    }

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
        message: registeredCount > 0
          ? `✅ 安装完成！\n- 根证书：${certStatus}\n- manifest 已注册到 ${registeredCount} 个 Office 应用\n\n${certMessage ? certMessage + '\n\n' : ''}${usageHint} → 找到「${addinName}」并添加。`
          : `⚠️ 未检测到 Office 应用。请确认已安装 Office 后重试。${certMessage ? '\n\n' + certMessage : ''}`,
      },
      message: '',
    });
  });

  // GET /api/office-addin/status — check if Office apps are installed
  fastify.get('/office-addin/status', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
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