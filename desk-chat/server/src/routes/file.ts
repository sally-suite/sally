import { FastifyInstance } from 'fastify';
import { spawn, execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import {
  getProjectRoot,
  resolveProjectPath,
  resolveProjectPathStrict,
  validateCreationWithinProject,
  validateRealPathWithinProject,
  assertNotProjectRoot
} from '../utils/file-utils';
import { resolveProjectRoot, DEFAULT_PROJECT_ID } from '../utils/project-root';
import {
  collectManifest,
  buildSyncPlan,
  writeSyncedFile,
  hashBuffer,
  hashFile,
  fileExists,
  normalizeRelPath,
  isSubPathOf,
  relativePathIsHiddenOrReserved,
  safeBase64Decode,
  MAX_MANIFEST_ITEMS,
  MAX_SYNC_FILE_BYTES,
  type SyncConflictPolicy,
  type SyncBackupMode,
} from '../service/file-sync';

const DEFAULT_PROJECT_ROOT = path.join(os.homedir(), '.Sally', 'data');

/** 云中转单文件上限：与企业服 multipart 50MB 上限对齐（docs 6.5） */
const MAX_TRANSIT_FILE_BYTES = 50 * 1024 * 1024;

/** 云中转拉取（pull-transit）的整体超时：拉字节 + 写盘 */
const TRANSIT_PULL_TIMEOUT_MS = 240 * 1000;

/** transitId 必须是 UUID（企业服的下载凭证格式），同时挡掉拼 URL 时的路径穿越 */
const TRANSIT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 路径解析（带中继护栏）。
 *
 * 中继回环请求（x-relay-request: 1，由企业服 exec 通道从远端浏览器/手机转发而来）
 * 一律限定在项目内：resolveProjectPath 的「绝对路径且不在项目根时直接使用」分支是给
 * 本地 CLI 用的，经隧道暴露出去就等于允许同账号的任意设备读写本机整块磁盘（docs 14.2 A#8）。
 * 桌面端本地 UI 的请求不受影响，行为与改动前完全一致。
 */
function resolveScopedPath(request: { headers: Record<string, any> }, root: string, filePath: string): string {
  return request.headers['x-relay-request'] === '1'
    ? resolveProjectPathStrict(root, filePath)
    : resolveProjectPath(root, filePath);
}

/** 云中转上传时的 Content-Type 猜测（覆盖常见类型，默认 octet-stream） */
function guessContentType(fileName: string): string {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const map: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
    webp: 'image/webp', svg: 'image/svg+xml',
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
    json: 'application/json', html: 'text/html', htm: 'text/html',
    zip: 'application/zip',
  };
  return map[ext] || 'application/octet-stream';
}

interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: number;
}

/**
 * Resolve the project root directory for a given project.
 * (Shared implementation lives in utils/project-root.ts.)
 */

function sendSse(raw: any, type: string, data: any) {
  raw.write(`event: ${type}\n`);
  raw.write(`data: ${JSON.stringify(data)}\n\n`);
}

const execFileAsync = promisify(execFile);

export interface OpenableApp {
    /** 平台相关标识：macOS 为 .app 路径，Windows 为 exe 路径，Linux 为 desktop-id；空字符串表示系统默认应用 */
    id: string;
    /** 展示名称 */
    name: string;
    /** 可执行文件/应用路径（open-with 时直接使用） */
    path: string;
    /** 是否系统默认处理程序 */
    isDefault?: boolean;
    /** 应用图标 PNG data URL（仅 macOS 提供） */
    icon?: string;
}

/** 无磁盘路径的内存文件写到这里，再交给系统应用打开 */
const TEMP_PREVIEW_DIR = path.join(os.tmpdir(), 'sally-preview-open');
const MAX_TEMP_FILE_SIZE = 50 * 1024 * 1024;

function openWithSystemApp(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const command = process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'rundll32.exe'
        : 'xdg-open';
    const args = process.platform === 'win32'
      ? ['url.dll,FileProtocolHandler', filePath]
      : [filePath];
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });

    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

function spawnDetached(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/** 提取应用图标的边长（以像素为单位，前端 16px 显示，取 2x 保证 retina 清晰度） */
const APP_ICON_PIXELS = 64;

/**
 * macOS：通过 NSWorkspace 枚举能打开该文件的所有应用，
 * 同时解析出系统默认处理应用，并为每个应用提取图标（缩放到小尺寸 PNG base64）。
 */
async function listOpenableAppsMac(absPath: string): Promise<{ defaultApp: OpenableApp | null; apps: OpenableApp[] }> {
  const script = `
    ObjC.import('AppKit');
    ObjC.import('Foundation');
    const ws = $.NSWorkspace.sharedWorkspace;
    const fileURL = $.NSURL.fileURLWithPath(${JSON.stringify(absPath)});
    const appName = (p) => {
      let n = String(p).split('/').pop() || String(p);
      if (n.endsWith('.app')) n = n.slice(0, -4);
      return n;
    };
    const iconB64 = (p) => {
      try {
        const img = ws.iconForFile(p);
        img.setSize($.NSMakeSize(${APP_ICON_PIXELS}, ${APP_ICON_PIXELS}));
        const rep = $.NSBitmapImageRep.alloc
          .initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
            null, ${APP_ICON_PIXELS}, ${APP_ICON_PIXELS}, 8, 4, true, false, $.NSCalibratedRGBColorSpace,
            ${APP_ICON_PIXELS} * 4, 32);
        const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
        $.NSGraphicsContext.saveGraphicsState;
        $.NSGraphicsContext.setCurrentContext(ctx);
        img.drawInRectFromRectOperationFraction(
          $.NSMakeRect(0, 0, ${APP_ICON_PIXELS}, ${APP_ICON_PIXELS}), $.NSZeroRect,
          $.NSCompositingOperationCopy, 1.0);
        ctx.flushGraphics;
        $.NSGraphicsContext.restoreGraphicsState;
        const png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary);
        return String(ObjC.unwrap(png.base64EncodedStringWithOptions(0)) || '');
      } catch (e) { return ''; }
    };
    let def = null;
    try {
      const defURL = ws.URLForApplicationToOpenURL(fileURL);
      if (defURL && !defURL.isNil()) {
        const p = ObjC.unwrap(defURL.path);
        if (p) def = { id: String(p), name: appName(p), path: String(p), icon: iconB64(p) };
      }
    } catch (e) {}
    const urls = ws.URLsForApplicationsToOpenURL(fileURL);
    const out = [];
    const count = urls ? urls.count : 0;
    for (let i = 0; i < count; i++) {
      const p = ObjC.unwrap(urls.objectAtIndex(i).path);
      if (!p) continue;
      out.push({ id: String(p), name: appName(p), path: String(p), icon: iconB64(p) });
    }
    JSON.stringify({ def: def, apps: out });
  `;
  const { stdout } = await execFileAsync('osascript', ['-l', 'JavaScript', '-e', script], { timeout: 20000 });
  const parsed = JSON.parse(stdout.trim());
  const toDataUrl = (icon?: string) => (icon ? `data:image/png;base64,${icon}` : undefined);
  const mapApp = (app: any): OpenableApp => ({
    id: String(app.id),
    name: String(app.name),
    path: String(app.path),
    icon: toDataUrl(app.icon),
  });
  return {
    defaultApp: parsed.def ? { ...mapApp(parsed.def), isDefault: true } : null,
    apps: (parsed.apps || []).map(mapApp),
  };
}

/** Windows：查注册表 OpenWithProgids / OpenWithList，解析 ProgID 的友好名称和 exe 路径，
 *  同时解析系统默认处理应用并提取各应用图标。 */
export async function listOpenableAppsWindows(absPath: string): Promise<{ defaultApp: OpenableApp | null; apps: OpenableApp[] }> {
  const ext = path.extname(absPath);
  if (!ext) return { defaultApp: null, apps: [] };
  const apps: OpenableApp[] = [];
  const seen = new Set<string>();

  /** reg query 输出的空值占位符（各语言系统不同） */
  const UNSET_VALUE_RE = /^\((value not set|数值未设置|値が設定されていません)\)$/i;

  const query = async (key: string): Promise<string[]> => {
    try {
      const { stdout } = await execFileAsync('reg', ['query', key], { timeout: 10000 });
      return stdout.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    } catch {
      return [];
    }
  };

  const parseLines = (lines: string[]) =>
    lines.map(l => l.split(/\s{2,}/)[0].trim()).filter(Boolean);

  /** 查询某个注册表值的 REG_SZ 内容；未设置时返回空串 */
  const queryValue = async (key: string, valueName?: string): Promise<string> => {
    try {
      const args = valueName ? ['reg', 'query', key, '/v', valueName] : ['reg', 'query', key, '/ve'];
      const { stdout } = await execFileAsync(args[0], args.slice(1), { timeout: 10000 });
      const m = stdout.match(/REG_SZ\s+(.*)/);
      const val = m ? m[1].trim() : '';
      if (!val || UNSET_VALUE_RE.test(val)) return '';
      return val;
    } catch {
      return '';
    }
  };

  /** exe 文件描述缓存：Code.exe -> "Visual Studio Code" */
  const fileDescriptionCache = new Map<string, string>();
  /** 取 exe 的版本信息 FileDescription（任务管理器/资源管理器显示的名称） */
  const getFileDescription = async (exePath: string): Promise<string> => {
    if (fileDescriptionCache.has(exePath)) return fileDescriptionCache.get(exePath) || '';
    let desc = '';
    try {
      const { stdout } = await execFileAsync('powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command',
          `(Get-Item -LiteralPath ${JSON.stringify(exePath)}).VersionInfo.FileDescription`],
        { timeout: 15000 });
      desc = stdout.trim();
      if (!desc || UNSET_VALUE_RE.test(desc)) desc = '';
    } catch { /* ignore */ }
    fileDescriptionCache.set(exePath, desc);
    return desc;
  };

  /** 解析 Windows 间接字符串 "@file,-id" 为实际显示名；不支持 @{package?resource} 形式 */
  const loadIndirectString = (s: string): Promise<string> => new Promise((resolve) => {
    if (!s.startsWith('@') || s.startsWith('@{')) return resolve('');
    const ps = `
      Add-Type -MemberDefinition '
        [DllImport("shlwapi.dll", CharSet=CharSet.Unicode)]
        public static extern int SHLoadIndirectString(string pszSource, System.Text.StringBuilder pszOutBuf, int cchOutBuf, System.IntPtr ppvReserved);
      ' -Name Shlwapi -Namespace Win32;
      $sb = New-Object System.Text.StringBuilder 1024;
      if ([Win32.Shlwapi]::SHLoadIndirectString(${JSON.stringify(s)}, $sb, 1024, [System.IntPtr]::Zero) -eq 0) { $sb.ToString() }
    `;
    execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 15000 })
      .then(({ stdout }) => resolve(stdout.trim()))
      .catch(() => resolve(''));
  });

  /** 取文件扩展名的系统默认 ProgId：优先 UserChoice，其次 HKCR\<ext> 默认值 */
  const getDefaultProgId = async (e: string): Promise<string> => {
    const userChoice = await queryValue(
      `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\${e}\\UserChoice`, 'ProgId',
    );
    if (userChoice) return userChoice;
    return queryValue(`HKCR\\${e}`);
  };

  /** 批量提取一组 exe 的主图标，返回 path -> data URL（PNG base64） */
  const extractIcons = async (exePaths: string[]): Promise<Map<string, string>> => {
    if (exePaths.length === 0) return new Map();
    const psList = exePaths.map(p => JSON.stringify(p)).join(',');
    const ps = `
      Add-Type -AssemblyName System.Drawing;
      $paths = @(${psList});
      $result = @{};
      foreach ($p in $paths) {
        try {
          $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($p);
          $ms = New-Object System.IO.MemoryStream;
          $icon.ToBitmap().Save($ms, [System.Drawing.Imaging.ImageFormat]::Png);
          $result[$p] = [Convert]::ToBase64String($ms.ToArray());
        } catch { $result[$p] = '' }
      }
      $result | ConvertTo-Json -Compress;
    `;
    try {
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 30000 });
      const parsed = JSON.parse(stdout.trim());
      const map = new Map<string, string>();
      for (const p of exePaths) {
        const b64 = parsed?.[p];
        if (b64) map.set(p, `data:image/png;base64,${b64}`);
      }
      return map;
    } catch {
      return new Map();
    }
  };

  const progIdLines = await query(`HKCR\\${ext}\\OpenWithProgids`);
  const progIds = parseLines(progIdLines).filter(l => l && !l.startsWith('HKEY_') && l !== ext);
  // OpenWithList: HKCR\<ext>\OpenWithList\<letter> 的 REG_SZ 值是 exe 文件名
  const owlLines = await query(`HKCR\\${ext}\\OpenWithList`);
  const owlKeys = parseLines(owlLines).filter(l => /^[a-zA-Z]$/.test(l));
  const owlExeNames: string[] = [];
  for (const key of owlKeys) {
    try {
      const { stdout } = await execFileAsync('reg', ['query', `HKCR\\${ext}\\OpenWithList\\${key}`], { timeout: 10000 });
      const match = stdout.match(/REG_SZ\s+(\S+\.exe)/i);
      if (match) owlExeNames.push(match[1]);
    } catch { /* ignore */ }
  }

  /** 解析 ProgID -> { exe, name }；已存在则返回该 app，否则新建并加入 apps */
  const resolveProgId = async (progId: string): Promise<OpenableApp | null> => {
    if (seen.has(progId)) return null;
    seen.add(progId);
    try {
      const { stdout } = await execFileAsync('reg', ['query', `HKCR\\${progId}\\shell\\open\\command`, '/ve'], { timeout: 10000 });
      const m = stdout.match(/REG_SZ\s+(.+)/);
      if (!m) return null;
      const cmdLine = m[1].trim();
      let exePath = '';
      if (cmdLine.startsWith('"')) {
        const end = cmdLine.indexOf('"', 1);
        exePath = end > 0 ? cmdLine.slice(1, end) : cmdLine.slice(1);
      } else {
        exePath = cmdLine.split(/\s+/)[0];
      }
      if (!exePath || !/\.exe$/i.test(exePath)) return null;
      // 按优先级解析展示名：
      // 1) FriendlyTypeName 值（@file,-id 间接字符串，解析出实际资源名）
      // 2) exe 的版本信息 FileDescription（如 "Visual Studio Code"、"Notepad"）
      // 3) exe 文件名去扩展名
      let name = '';
      const friendlyTypeName = await queryValue(`HKCR\\${progId}`, 'FriendlyTypeName');
      if (friendlyTypeName) name = await loadIndirectString(friendlyTypeName);
      if (!name) name = await getFileDescription(exePath);
      if (/\.exe$/i.test(name) && name.toLowerCase() === path.basename(exePath).toLowerCase()) {
        name = name.replace(/\.exe$/i, '');
      }
      if (!name) name = path.basename(exePath).replace(/\.exe$/i, '');
      const lower = exePath.toLowerCase();
      let app = apps.find((a) => a.path.toLowerCase() === lower);
      if (!app) {
        app = { id: exePath, name, path: exePath };
        apps.push(app);
      }
      return app;
    } catch {
      return null;
    }
  };

  // 先解析默认应用
  let defaultApp: OpenableApp | null = null;
  const defaultProgId = await getDefaultProgId(ext);
  if (defaultProgId) {
    const resolved = await resolveProgId(defaultProgId);
    if (resolved) defaultApp = { ...resolved, isDefault: true };
  }

  for (const progId of progIds) await resolveProgId(progId);
  for (const exeName of owlExeNames) await resolveProgId(exeName);

  // 批量提取所有应用图标（含默认应用）
  const exePaths = Array.from(new Set(
    [...apps.map((a) => a.path), ...(defaultApp ? [defaultApp.path] : [])].filter(Boolean),
  ));
  const icons = await extractIcons(exePaths);
  for (const app of apps) {
    app.icon = icons.get(app.path);
  }
  if (defaultApp) defaultApp.icon = icons.get(defaultApp.path);

  return { defaultApp, apps };
}

/** Linux：解析 .desktop 文件 MimeType 关联 */
async function listOpenableAppsLinux(absPath: string): Promise<OpenableApp[]> {
  let mime = '';
  try {
    const { stdout } = await execFileAsync('xdg-mime', ['query', 'filetype', absPath], { timeout: 10000 });
    mime = stdout.trim();
  } catch {
    return [];
  }
  if (!mime) return [];
  const dirs = [
    path.join(process.env.HOME || '', '.local/share/applications'),
    '/usr/local/share/applications',
    '/usr/share/applications',
  ];
  const apps: OpenableApp[] = [];
  const seen = new Set<string>();
  const mimeEscaped = mime.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mimeRegex = new RegExp(`(?:^|;)MimeType=;?[^\\n]*\\b${mimeEscaped}\\b(?:;|\\n)`);
  for (const dir of dirs) {
    let files: string[] = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const file of files) {
      if (!file.endsWith('.desktop')) continue;
      const desktopId = file.replace(/\.desktop$/, '');
      if (seen.has(desktopId)) continue;
      try {
        const content = await fs.readFile(path.join(dir, file), 'utf-8');
        if (!mimeRegex.test(content + '\n')) continue;
        const nameMatch = content.match(/^Name=([^\n]*)/m);
        const execMatch = content.match(/^Exec=([^\n]*)/m);
        const name = (nameMatch ? nameMatch[1] : desktopId).trim();
        const exec = execMatch ? execMatch[1] : '';
        seen.add(desktopId);
        apps.push({ id: desktopId, name, path: exec });
      } catch { /* ignore */ }
    }
  }
  return apps;
}

/** /apps 结果缓存：避免每次都跑 osascript + 图标提取 */
const openableAppsCache = new Map<string, { cacheKey: string; apps: OpenableApp[] }>();

/** 枚举系统中能打开指定文件的应用列表（首项为系统默认应用；macOS 会附带真实图标） */
async function listOpenableApps(absPath: string): Promise<OpenableApp[]> {
  const stat = await fs.stat(absPath);
  if (!stat.isFile()) throw new Error('Path is not a file');

  const cacheKey = `${stat.mtimeMs}:${stat.size}`;
  const cached = openableAppsCache.get(absPath);
  if (cached && cached.cacheKey === cacheKey) return cached.apps;

  let apps: OpenableApp[] = [];
  let defaultApp: OpenableApp | null = null;
  try {
    if (process.platform === 'darwin') {
      const result = await listOpenableAppsMac(absPath);
      apps = result.apps;
      defaultApp = result.defaultApp;
    } else if (process.platform === 'win32') {
      const result = await listOpenableAppsWindows(absPath);
      apps = result.apps;
      defaultApp = result.defaultApp;
    } else {
      apps = await listOpenableAppsLinux(absPath);
    }
  } catch (err) {
    console.warn('[file] failed to list openable apps:', err);
    apps = [];
  }
  if (!defaultApp) {
    defaultApp = { id: '', name: '系统默认应用', path: '', isDefault: true };
  }
  const result = [defaultApp, ...apps];
  if (openableAppsCache.size > 32) openableAppsCache.clear();
  openableAppsCache.set(absPath, { cacheKey, apps: result });
  return result;
}

/** 用指定应用打开文件；appId 为空则走系统默认 */
async function openWithApp(absPath: string, appId?: string): Promise<void> {
  if (!appId) {
    await openWithSystemApp(absPath);
    return;
  }
  if (process.platform === 'darwin') {
    // appId 为 .app 完整路径
    if (!appId.endsWith('.app') || appId.includes('..')) throw new Error('Invalid appId');
    await spawnDetached('open', ['-a', appId, absPath]);
    return;
  }
  if (process.platform === 'win32') {
    // appId 为 exe 路径
    if (!/\.exe$/i.test(appId) || appId.includes('..')) throw new Error('Invalid appId');
    await fs.access(appId);
    await spawnDetached(appId, [absPath]);
    return;
  }
  // Linux: appId 为 desktop-id，仅允许安全字符
  if (!/^[a-zA-Z0-9._-]+$/.test(appId)) throw new Error('Invalid appId');
  try {
    await spawnDetached('gtk-launch', [appId, absPath]);
  } catch {
    await openWithSystemApp(absPath);
  }
}

/** 将内存文件写入临时预览目录（保留原文件名），返回绝对路径 */
async function saveTempPreviewFile(fileName: string, contentBase64: string): Promise<string> {
  const safeName = path.basename(fileName || 'file').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
  if (!safeName || safeName === '.' || safeName === '..') throw new Error('Invalid fileName');
  const buffer = Buffer.from(contentBase64, 'base64');
  if (buffer.length > MAX_TEMP_FILE_SIZE) throw new Error('File too large (max 50MB)');
  await fs.mkdir(TEMP_PREVIEW_DIR, { recursive: true });
  const tempPath = path.join(TEMP_PREVIEW_DIR, safeName);
  await fs.writeFile(tempPath, new Uint8Array(buffer));
  return tempPath;
}

/** 校验 tempPath 确实位于临时预览目录内，防止路径穿越 */
function validateTempPath(tempPath: string): string {
  const resolved = path.resolve(tempPath);
  const dir = path.resolve(TEMP_PREVIEW_DIR) + path.sep;
  if (!resolved.startsWith(dir)) throw new Error('Invalid tempPath');
  return resolved;
}

/** 清理过期的临时预览文件（> 24h） */
async function cleanupTempPreviewFiles(): Promise<void> {
  try {
    const entries = await fs.readdir(TEMP_PREVIEW_DIR);
    const now = Date.now();
    for (const entry of entries) {
      const full = path.join(TEMP_PREVIEW_DIR, entry);
      try {
        const stat = await fs.stat(full);
        if (now - stat.mtimeMs > 24 * 60 * 60 * 1000) await fs.unlink(full);
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

async function readDirRecursive(dir: string, root: string): Promise<FileEntry[]> {
  const entries: FileEntry[] = [];
  const items = await fs.readdir(dir, { withFileTypes: true });
  for (const item of items) {
    // skip hidden files/directories
    if (item.name.startsWith('.')) continue;
    // skip wiki directory
    if (item.name === 'wiki' && item.isDirectory()) continue;
    const fullPath = path.join(dir, item.name);
    const relativePath = path.relative(root, fullPath);
    const entry: FileEntry = { name: item.name, path: relativePath, isDirectory: item.isDirectory() };
    if (!item.isDirectory()) {
      try {
        const stat = await fs.stat(fullPath);
        entry.size = stat.size;
        entry.lastModified = stat.mtimeMs;
      } catch { /* ignore */ }
    }
    entries.push(entry);
    if (item.isDirectory()) {
      const subEntries = await readDirRecursive(fullPath, root);
      entries.push(...subEntries);
    }
  }
  return entries;
}

/** 整目录打包的预算：与云中转单文件上限对齐，避免为一个预览页拖垮上行带宽 */
const BUNDLE_MAX_FILES = 500;
const BUNDLE_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const BUNDLE_MAX_DEPTH = 8;
/** 打包时跳过的目录：体积大且与预览无关 */
const BUNDLE_SKIP_DIRS = new Set(['node_modules', 'wiki', 'dist', 'build', '.next', '__pycache__']);

interface BundleEntry {
  /** bundle 内的相对路径（posix 分隔，即 <base> 解析出来的形状） */
  relPath: string;
  absPath: string;
  name: string;
  size: number;
  mtimeMs: number;
}

/**
 * 遍历目录收集待打包文件（docs 14.2 A#7）。
 * 跳过隐藏项、依赖/构建产物目录与符号链接（链接指向目录外的文件不属于本次预览），
 * 超预算即停止并把 truncated 置真——宁可不完整，也不能把一个 monorepo 整棵传上云。
 */
async function collectBundleEntries(dirAbs: string): Promise<{ files: BundleEntry[]; totalBytes: number; truncated: boolean }> {
  const files: BundleEntry[] = [];
  let totalBytes = 0;
  let truncated = false;

  const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (truncated) return;
    if (depth > BUNDLE_MAX_DEPTH) {
      truncated = true;
      return;
    }
    const items = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const item of items) {
      if (truncated) return;
      if (item.name.startsWith('.') || item.isSymbolicLink()) continue;
      const fullPath = path.join(dir, item.name);
      const relPath = rel ? `${rel}/${item.name}` : item.name;
      if (item.isDirectory()) {
        if (BUNDLE_SKIP_DIRS.has(item.name)) continue;
        await walk(fullPath, relPath, depth + 1);
        continue;
      }
      if (!item.isFile()) continue;
      const stat = await fs.stat(fullPath).catch(() => null);
      if (!stat || stat.size > MAX_TRANSIT_FILE_BYTES) continue;
      if (files.length >= BUNDLE_MAX_FILES || totalBytes + stat.size > BUNDLE_MAX_TOTAL_BYTES) {
        truncated = true;
        return;
      }
      files.push({ relPath, absPath: fullPath, name: item.name, size: stat.size, mtimeMs: Math.round(stat.mtimeMs) });
      totalBytes += stat.size;
    }
  };

  await walk(dirAbs, '', 1);
  return { files, totalBytes, truncated };
}

export async function fileRoutes(fastify: FastifyInstance) {
  // GET /api/file/watch?projectId=1
  fastify.get('/watch', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId } = request.query as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const rootStat = await fs.stat(root);
    if (!rootStat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Project path is not a directory' });

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    reply.raw.flushHeaders?.();

    let closed = false;
    let watcher: fsSync.FSWatcher | null = null;
    const heartbeat = setInterval(() => {
      if (!closed) sendSse(reply.raw, 'ping', { time: Date.now() });
    }, 25000);

    const close = () => {
      closed = true;
      clearInterval(heartbeat);
      watcher?.close();
      watcher = null;
    };

    try {
      watcher = fsSync.watch(root, { recursive: true }, (eventType, filename) => {
        if (closed) return;
        const relativePath = filename ? filename.toString().replace(/\\/g, '/') : '';
        if (relativePath.split('/').some((part) => part.startsWith('.') || part === 'wiki')) return;
        sendSse(reply.raw, 'change', {
          eventType,
          path: relativePath,
          time: Date.now(),
        });
      });
      sendSse(reply.raw, 'ready', { time: Date.now() });
    } catch (error) {
      close();
      sendSse(reply.raw, 'error', { message: error instanceof Error ? error.message : 'Failed to watch project files' });
      reply.raw.end();
      return;
    }

    request.raw.on('close', close);
  });

  // POST /api/file/open
  fastify.post('/open', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    await fs.stat(safePath);
    await openWithSystemApp(safePath);
    return { code: 0, data: null, message: 'Opened successfully' };
  });

  // POST /api/file/apps — 枚举能打开指定文件的应用列表
  // 入参二选一：{ projectId, filePath } 项目内文件；{ projectId, fileName, contentBase64 } 内存文件（写入临时目录后枚举）
  fastify.post('/apps', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, fileName, contentBase64 } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    let absPath: string;
    let tempPath: string | undefined;
    try {
      if (filePath) {
        const resolvedPath = resolveScopedPath(request, root, filePath);
        absPath = validateRealPathWithinProject(root, resolvedPath);
      } else if (fileName && contentBase64) {
        cleanupTempPreviewFiles();
        tempPath = await saveTempPreviewFile(fileName, contentBase64);
        absPath = tempPath;
      } else {
        return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath or fileName/contentBase64' });
      }
      const apps = await listOpenableApps(absPath);
      return { code: 0, data: { apps, tempPath }, message: '' };
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }
  });

  // POST /api/file/open-with — 用指定应用打开文件
  // 入参：{ projectId, filePath, appId? } 项目内文件；或 { projectId, tempPath, appId? }（/apps 返回的临时文件）
  fastify.post('/open-with', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, tempPath, appId } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    try {
      let absPath: string;
      if (filePath) {
        const resolvedPath = resolveScopedPath(request, root, filePath);
        absPath = validateRealPathWithinProject(root, resolvedPath);
      } else if (tempPath) {
        absPath = validateTempPath(tempPath);
      } else {
        return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath or tempPath' });
      }
      await fs.stat(absPath);
      await openWithApp(absPath, appId);
      return { code: 0, data: null, message: 'Opened successfully' };
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }
  });

  // POST /api/file/open-folder
  fastify.post('/open-folder', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, dirPath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    const stat = await fs.stat(safePath);
    if (!stat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
    await openWithSystemApp(safePath);
    return { code: 0, data: null, message: 'Folder opened successfully' };
  });

  // POST /api/file/delete
  fastify.post('/delete', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    await fs.unlink(safePath);
    return { code: 0, data: null, message: 'File deleted successfully' };
  });

  // POST /api/file/download_url
  fastify.post('/download_url', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    await fs.access(resolvedPath);
    return { code: 0, data: { url: `file://${resolvedPath}` }, message: '' };
  });

  // POST /api/file/exists
  fastify.post('/exists', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    try {
      await fs.access(resolvedPath);
      return { code: 0, data: { exists: true }, message: '' };
    } catch {
      return { code: 0, data: { exists: false }, message: '' };
    }
  });

  // POST /api/file/list
  fastify.post('/list', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath = '/', recursive = false } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, dirPath);
    const stat = await fs.stat(resolvedPath);
    if (!stat.isDirectory()) return reply.code(400).send({ code: 400, data: null, message: 'Path is not a directory' });
    let entries: FileEntry[];
    if (recursive) {
      entries = await readDirRecursive(resolvedPath, root);
    } else {
      const items = await fs.readdir(resolvedPath, { withFileTypes: true });
      entries = items
        .filter((item) => !item.name.startsWith('.') && !(item.name === 'wiki' && item.isDirectory()))
        .map((item) => {
          const fullPath = path.join(resolvedPath, item.name);
          const relativePath = path.relative(root, fullPath);
          const entry: FileEntry = { name: item.name, path: relativePath, isDirectory: item.isDirectory() };
          if (!item.isDirectory()) {
            try {
              const s = fsSync.statSync(fullPath);
              entry.size = s.size;
              entry.lastModified = s.mtimeMs;
            } catch { /* ignore */ }
          }
          return entry;
        });
    }
    return { code: 0, data: { entries }, message: '' };
  });

  // POST /api/file/mkdir
  fastify.post('/mkdir', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, dirPath);
    await fs.mkdir(resolvedPath, { recursive: true });
    return { code: 0, data: null, message: 'Directory created successfully' };
  });

  // POST /api/file/rmdir
  fastify.post('/rmdir', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, dirPath, recursive = false } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !dirPath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or dirPath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, dirPath);
    const safePath = validateRealPathWithinProject(root, resolvedPath);
    assertNotProjectRoot(root, safePath);
    await fs.rm(safePath, { recursive, force: true });
    return { code: 0, data: null, message: 'Directory removed successfully' };
  });

  // POST /api/file/stat
  fastify.post('/stat', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    const stat = await fs.stat(resolvedPath);
    const relativePath = path.relative(root, resolvedPath);
    if (stat.isDirectory()) {
      const items = await fs.readdir(resolvedPath, { withFileTypes: true });
      const entries: FileEntry[] = items
        .filter((item) => !item.name.startsWith('.') && !(item.name === 'wiki' && item.isDirectory()))
        .map((item) => {
          const fullPath = path.join(resolvedPath, item.name);
          const relPath = path.relative(root, fullPath);
          const entry: FileEntry = { name: item.name, path: relPath, isDirectory: item.isDirectory() };
          if (!item.isDirectory()) {
            try {
              const s = fsSync.statSync(fullPath);
              entry.size = s.size;
              entry.lastModified = s.mtimeMs;
            } catch { /* ignore */ }
          }
          return entry;
        });
      return {
        code: 0,
        data: {
          name: path.basename(resolvedPath),
          path: relativePath,
          isDirectory: true,
          entries,
        },
        message: '',
      };
    }
    return {
      code: 0,
      data: {
        name: path.basename(resolvedPath),
        path: relativePath,
        size: stat.size,
        lastModified: stat.mtimeMs,
        isDirectory: false,
        mimeType: 'application/octet-stream',
      },
      message: '',
    };
  });

  // POST /api/file/read
  fastify.post('/read', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, encoding = 'utf-8' } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    if (encoding === 'base64') {
      const buffer = await fs.readFile(resolvedPath);
      const content = buffer.toString('base64');
      return { code: 0, data: { content, encoding: 'base64', size: buffer.length }, message: '' };
    } else {
      const content = await fs.readFile(resolvedPath, 'utf-8');
      return { code: 0, data: { content, encoding: 'utf-8', size: Buffer.byteLength(content, 'utf-8') }, message: '' };
    }
  });

  // POST /api/file/project-path
  fastify.post('/project-path', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolved = path.resolve(root);
    return { code: 0, data: { path: resolved }, message: '' };
  });

  // POST /api/file/write
  fastify.post('/write', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, filePath, content, encoding = 'utf-8' } = request.body as any;
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    if (content === undefined || content === null) return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const resolvedPath = resolveScopedPath(request, root, filePath);
    // 中继请求补一道 symlink 护栏：写入目标通常还不存在，resolveScopedPath 只挡得住字面
    // 路径，中间目录被做成软链时字节仍会落到项目外（本地 CLI 保持原有宽松行为）
    if (request.headers['x-relay-request'] === '1') {
      validateCreationWithinProject(root, resolvedPath);
    }
    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    if (encoding === 'base64') {
      const buffer = Buffer.from(content, 'base64');
      await fs.writeFile(resolvedPath, new Uint8Array(buffer));
    } else {
      await fs.writeFile(resolvedPath, content, 'utf-8');
    }
    return { code: 0, data: null, message: 'File written successfully' };
  });

  // ── sync: manifest / sync / sync-push ──────────────────────────────────

  // POST /api/file/manifest — collect sha256 manifest for local files/dirs
  fastify.post('/manifest', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { projectId, paths = [], dirPaths = [] } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    if (!Array.isArray(paths) || !Array.isArray(dirPaths)) {
      return reply.code(400).send({ code: 400, data: null, message: 'paths and dirPaths must be arrays' });
    }
    if (paths.length + dirPaths.length > MAX_MANIFEST_ITEMS) {
      return reply.code(400).send({ code: 400, data: null, message: `Too many paths (max ${MAX_MANIFEST_ITEMS})` });
    }
    if (![...paths, ...dirPaths].every((p) => typeof p === 'string' && p.length > 0 && p.length < 4096)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid path entry' });
    }

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const { items, skipped, errors } = await collectManifest(root, paths, dirPaths);
    return { code: 0, data: { root, items, skipped, errors }, message: '' };
  });

  // POST /api/file/sync — receive a synced file (same contract as enterprise)
  fastify.post('/sync', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const {
      projectId, filePath, targetDir = '', content, sha256, size, mtime,
      conflictPolicy = 'backup', backupMode = 'dir', runId, expectedSha256,
    } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    if (!filePath || typeof filePath !== 'string') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing filePath' });
    }
    if (!content || typeof content !== 'string') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });
    }
    if (!['overwrite', 'backup', 'skip'].includes(conflictPolicy)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid conflictPolicy' });
    }
    if (!['suffix', 'dir'].includes(backupMode)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid backupMode' });
    }

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    // Size-checked BEFORE allocation to avoid an OOM DoS from a huge base64 body.
    const buf = safeBase64Decode(content, MAX_SYNC_FILE_BYTES);
    if (!buf) {
      return reply.code(413).send({ code: 413, data: null, message: 'File too large (max 32MB)' });
    }

    const relPath = normalizeRelPath(path.join(targetDir, filePath));
    if (relativePathIsHiddenOrReserved(relPath)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Reserved path' });
    }
    const dest = resolveScopedPath(request, root, relPath);
    if (!isSubPathOf(root, dest)) {
      return reply.code(403).send({ code: 403, data: null, message: 'Path traversal' });
    }

    const result = await writeSyncedFile({
      dest, root, relPath, buf, sha256, mtime,
      conflictPolicy: conflictPolicy as SyncConflictPolicy,
      backupMode: backupMode as SyncBackupMode,
      runId, expectedSha256,
    });
    return { code: 0, data: result, message: '' };
  });

  // POST /api/file/sync-push — forward a local file to the enterprise server
  fastify.post('/sync-push', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const {
      projectId, path: filePath, remoteProjectId, targetDir = '',
      conflictPolicy = 'backup', backupMode = 'dir', runId, expectedSha256, sourceId,
    } = request.body as any;
    if (projectId === undefined || projectId === null || projectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    if (!filePath) return reply.code(400).send({ code: 400, data: null, message: 'Missing path' });
    if (remoteProjectId === undefined || remoteProjectId === null || remoteProjectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing remoteProjectId' });
    }

    // Resolve the target enterprise credentials: an explicit per-source id
    // (multi-enterprise) or the legacy default session.
    let enterpriseUrl: string;
    let enterpriseToken: string;
    if (sourceId) {
      const { resolveSource } = await import('../service/sources');
      const source = await resolveSource(sourceId);
      if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
        return reply.code(401).send({ code: 401, data: null, message: 'NO_ENTERPRISE_SESSION' });
      }
      enterpriseUrl = source.baseUrl.replace(/\/+$/, '');
      enterpriseToken = source.credential;
    } else {
      // Legacy: load enterprise session (stored by POST /auth/enterprise/login)
      const { getEnterpriseSession } = await import('../service/enterprise-auth');
      const session = await getEnterpriseSession();
      if (!session || !session.token || !session.url) {
        return reply.code(401).send({ code: 401, data: null, message: 'NO_ENTERPRISE_SESSION' });
      }
      enterpriseUrl = session.url.replace(/\/+$/, '');
      enterpriseToken = session.token;
    }

    // Resolve local file
    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const relPath = normalizeRelPath(filePath);
    if (relativePathIsHiddenOrReserved(relPath)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Reserved path' });
    }
    const absPath = resolveScopedPath(request, root, relPath);
    if (!isSubPathOf(root, absPath)) {
      return reply.code(403).send({ code: 403, data: null, message: 'Path traversal' });
    }

    // SECURITY: Check file size BEFORE reading to prevent OOM on large files
    let stat: fsSync.Stats;
    try {
      stat = await fs.stat(absPath);
    } catch (err: any) {
      return reply.code(404).send({ code: 404, data: null, message: 'File not found' });
    }
    if (!stat.isFile()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Not a file' });
    }
    if (stat.size > MAX_SYNC_FILE_BYTES) {
      return reply.code(413).send({ code: 413, data: null, message: 'File too large (max 32MB)' });
    }

    let buf: Buffer;
    try {
      buf = await fs.readFile(absPath);
    } catch (err: any) {
      return reply.code(404).send({ code: 404, data: null, message: 'File not found' });
    }

    const sha256 = hashBuffer(buf);

    // Forward to enterprise /api/file/sync
    const payload = {
      projectId: remoteProjectId,
      filePath: relPath,
      targetDir,
      content: buf.toString('base64'),
      sha256,
      size: buf.length,
      mtime: stat.mtimeMs,
      conflictPolicy,
      backupMode,
      runId,
      expectedSha256,
    };

    // Abort the forwarded request when the desktop client disconnects/cancels,
    // combined with a hard 30s timeout so a hung enterprise server can't pin
    // this request forever.
    const fwd = new AbortController();
    const timeout = setTimeout(() => fwd.abort(new Error('timeout')), 30000);
    const onClientGone = () => fwd.abort(new Error('client-aborted'));
    request.raw.once('aborted', onClientGone);
    request.raw.once('close', onClientGone);

    try {
      const resp = await fetch(`${enterpriseUrl}/api/file/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${enterpriseToken}`,
        },
        body: JSON.stringify(payload),
        signal: fwd.signal,
      });
      if (!resp.ok) {
        const text = await resp.text();
        if (resp.status === 401) {
          return reply.code(401).send({ code: 401, data: null, message: 'REMOTE_UNAUTHORIZED' });
        }
        return reply.code(resp.status).send({ code: resp.status, data: null, message: text || 'Enterprise sync failed' });
      }
      const result = await resp.json();
      return result;
    } catch (err: any) {
      if (fwd.signal.aborted && request.raw.destroyed) {
        // Client went away — nothing to reply to; don't log as a server fault.
        return reply.code(499).send({ code: 499, data: null, message: 'Client closed request' });
      }
      return reply.code(502).send({ code: 502, data: null, message: `Enterprise unreachable: ${err.message}` });
    } finally {
      clearTimeout(timeout);
      request.raw.off('aborted', onClientGone);
      request.raw.off('close', onClientGone);
    }
  });

  // POST /api/file/upload-transit —— 文件云中转回环上传（docs 6.5）
  // 仅由 relay 隧道回环调用：收到企业服下发的小 JSON 指令后，读取本地项目文件，
  // 用来源企业源凭证 HTTPS multipart 上传到企业服 /api/relay/transit/upload 暂存。
  // 文件字节不经中继 WS，桌面端也不因此暴露任何入站端口。
  fastify.post('/upload-transit', async (request, reply) => {
    // 仅允许中继回环流量（外部直刷该路径一律拒绝）
    if (request.headers['x-relay-request'] !== '1') {
      return reply.code(403).send({ code: 403, data: null, message: 'Relay loopback only' });
    }
    const { transitId, projectId, filePath, expectedMtimeMs, expectedSize } = request.body as any;
    if (!transitId) return reply.code(400).send({ code: 400, data: null, message: 'Missing transitId' });
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }

    // 定位来源企业源（云端上传目的地）：优先用隧道注入的 sourceId，回退默认企业源
    const { resolveSource, getDefaultEnterpriseSource } = await import('../service/sources');
    const sourceIdHeader = String(request.headers['x-relay-source-id'] || '');
    const source = (sourceIdHeader ? await resolveSource(sourceIdHeader) : null)
      || await getDefaultEnterpriseSource();
    if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
      return reply.code(500).send({ code: 500, data: null, message: 'NO_ENTERPRISE_SESSION' });
    }

    // 定位本地文件：与 /delete 一致的路径防护（防穿越 + 防 symlink 逃逸）
    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }
    const resolvedPath = resolveScopedPath(request, root, filePath);
    let safePath: string;
    try {
      safePath = validateRealPathWithinProject(root, resolvedPath);
    } catch (err: any) {
      return reply.code(403).send({ code: 403, data: null, message: err?.message || 'Invalid path' });
    }
    const stat = await fs.stat(safePath);
    if (!stat.isFile()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Path is not a file' });
    }
    // 与企业服 multipart 上限（50MB）对齐：超限直接拒绝，不发起上传
    if (stat.size > MAX_TRANSIT_FILE_BYTES) {
      return reply.code(413).send({ code: 413, data: null, message: 'File too large for transit (max 50MB)' });
    }

    // 幂等命中：企业服已暂存该文件且告知了期望指纹，本地 mtime/size 一致则
    // 直接确认——既不读盘也不上传，省掉一次完整上行（预览反复打开的主要开销）
    const wantMtime = Number(expectedMtimeMs);
    const wantSize = Number(expectedSize);
    if (Number.isFinite(wantMtime) && Number.isFinite(wantSize)
      && Math.round(stat.mtimeMs) === wantMtime && stat.size === wantSize) {
      return {
        code: 0,
        data: {
          transitId: String(transitId),
          fileName: path.basename(safePath),
          notModified: true,
          mtimeMs: wantMtime,
          size: wantSize,
        },
        message: '',
      };
    }

    const buffer = await fs.readFile(safePath);
    const fileName = path.basename(safePath);
    const contentType = guessContentType(fileName);

    // HTTPS multipart 上传企业服暂存（AbortController 限时，防止挂死信令通道）
    const fwd = new AbortController();
    const timeout = setTimeout(() => fwd.abort(new Error('timeout')), 120_000);
    try {
      const form = new FormData();
      form.append('transitId', String(transitId));
      form.append('file', new Blob([new Uint8Array(buffer)], { type: contentType }), fileName);
      // 随上传回传源文件指纹：企业服写入 sidecar，作为下次幂等复用的期望值
      const uploadUrl = `${source.baseUrl.replace(/\/+$/, '')}/api/relay/transit/upload`
        + `?transitId=${encodeURIComponent(String(transitId))}`
        + `&projectId=${encodeURIComponent(String(projectId))}`
        + `&filePath=${encodeURIComponent(String(filePath))}`
        + `&mtimeMs=${encodeURIComponent(String(Math.round(stat.mtimeMs)))}`;
      const resp = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${source.credential}` },
        body: form,
        signal: fwd.signal,
      });
      const text = await resp.text();
      let payload: any = null;
      try { payload = text ? JSON.parse(text) : null; } catch { /* 非 JSON 响应 */ }
      if (!resp.ok || !payload || payload.code !== 0) {
        return reply.code(502).send({
          code: 502,
          data: null,
          message: payload?.message || `Enterprise transit upload failed (${resp.status})`,
        });
      }
      return {
        code: 0,
        data: { transitId: String(transitId), fileName, size: buffer.length, contentType },
        message: '',
      };
    } catch (err: any) {
      return reply.code(502).send({ code: 502, data: null, message: `Enterprise unreachable: ${err?.message || err}` });
    } finally {
      clearTimeout(timeout);
    }
  });

  // POST /api/file/transit-dir —— HTML 预览整目录打包上传（docs 8.3 边界① / 14.2 A#7）
  // 仅由 relay 隧道回环调用：企业服下发 {bundleId, projectId, dirPath}，本机遍历该目录，
  // 把每个文件 multipart 上传到企业服 /api/relay/bundle/upload，让预览页可以用
  // <base href> 原生解析相对子资源（css/js/图片/字体，含外链 CSS 里的 url()）。
  // 字节同样走 HTTPS 出站，不占中继 WS；企业服回传的 expectedFiles 指纹用于跳过未改动的文件。
  fastify.post('/transit-dir', async (request, reply) => {
    if (request.headers['x-relay-request'] !== '1') {
      return reply.code(403).send({ code: 403, data: null, message: 'Relay loopback only' });
    }
    const { bundleId, projectId, dirPath, expectedFiles } = request.body as any;
    if (!bundleId || !TRANSIT_ID_RE.test(String(bundleId))) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid bundleId' });
    }
    if (projectId === undefined || projectId === null || projectId === '') {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }

    const { resolveSource, getDefaultEnterpriseSource } = await import('../service/sources');
    const sourceIdHeader = String(request.headers['x-relay-source-id'] || '');
    const source = (sourceIdHeader ? await resolveSource(sourceIdHeader) : null)
      || await getDefaultEnterpriseSource();
    if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
      return reply.code(500).send({ code: 500, data: null, message: 'NO_ENTERPRISE_SESSION' });
    }

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }
    const dirAbs = resolveScopedPath(request, root, String(dirPath || '.'));
    let safeDir: string;
    try {
      safeDir = validateRealPathWithinProject(root, dirAbs);
    } catch (err: any) {
      return reply.code(403).send({ code: 403, data: null, message: err?.message || 'Invalid path' });
    }
    const dirStat = await fs.stat(safeDir).catch(() => null);
    if (!dirStat || !dirStat.isDirectory()) {
      return reply.code(400).send({ code: 400, data: null, message: 'dirPath is not a directory' });
    }

    const collected = await collectBundleEntries(safeDir);
    const uploadBase = `${source.baseUrl.replace(/\/+$/, '')}/api/relay/bundle/upload`;
    const expected = (expectedFiles && typeof expectedFiles === 'object')
      ? expectedFiles as Record<string, { mtimeMs?: number; size?: number }>
      : {};
    let uploaded = 0;
    let reused = 0;
    const failures: string[] = [];

    for (const item of collected.files) {
      const want = expected[item.relPath];
      if (want && Number.isFinite(Number(want.mtimeMs)) && Number(want.mtimeMs) === item.mtimeMs
        && Number(want.size) === item.size) {
        reused += 1;
        continue;
      }
      let buffer: Buffer;
      try {
        buffer = await fs.readFile(item.absPath);
      } catch {
        failures.push(item.relPath);
        continue;
      }
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(buffer)], { type: guessContentType(item.name) }), item.name);
      const uploadUrl = `${uploadBase}?bundleId=${encodeURIComponent(String(bundleId))}`
        + `&path=${encodeURIComponent(item.relPath)}`
        + `&projectId=${encodeURIComponent(String(projectId))}`
        + `&dirPath=${encodeURIComponent(String(dirPath || ''))}`
        + `&mtimeMs=${encodeURIComponent(String(item.mtimeMs))}`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(new Error('timeout')), 120_000);
      try {
        const resp = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${source.credential}` },
          body: form,
          signal: ctrl.signal,
        });
        const text = await resp.text();
        let payload: any = null;
        try { payload = text ? JSON.parse(text) : null; } catch { /* 非 JSON 响应 */ }
        if (!resp.ok || !payload || payload.code !== 0) {
          failures.push(`${item.relPath}: ${payload?.message || `HTTP ${resp.status}`}`);
          continue;
        }
        uploaded += 1;
      } catch (err: any) {
        failures.push(`${item.relPath}: ${err?.message || 'upload failed'}`);
      } finally {
        clearTimeout(timer);
      }
    }

    // 全部「需要上传的」都失败才算失败；全部命中复用（uploaded=0, failures=0）是正常快路径
    if (failures.length > 0 && failures.length === collected.files.length - reused) {
      return reply.code(502).send({
        code: 502,
        data: null,
        message: `Bundle upload failed: ${failures.slice(0, 3).join('; ') || 'no file uploaded'}`,
      });
    }
    return {
      code: 0,
      data: {
        bundleId: String(bundleId),
        files: collected.files.length,
        uploaded,
        reused,
        totalBytes: collected.totalBytes,
        truncated: collected.truncated,
        failed: failures.length,
      },
      message: '',
    };
  });

  // POST /api/file/pull-transit —— 文件云中转下行拉取（写入方向，docs 6.5 / 14.2 A#1）
  // 仅由 relay 隧道回环调用：远端浏览器先把待写入的字节暂存到企业服
  // （POST /api/relay/transit/stash），桌面端再用企业源凭证 HTTPS 拉回并写入项目内路径。
  // 于是上传不再把 1.33x 膨胀的 base64 塞进 exec 信令通道——exec 只承载这条小 JSON
  // 指令和它的结果，方向上与「预览下载」完全对称。
  fastify.post('/pull-transit', async (request, reply) => {
    // 仅允许中继回环流量（桌面端本地 UI 也不该走这条路，它没有暂存对象）
    if (request.headers['x-relay-request'] !== '1') {
      return reply.code(403).send({ code: 403, data: null, message: 'Relay loopback only' });
    }
    const { transitId, projectId, filePath, overwrite } = request.body as any;
    if (!TRANSIT_ID_RE.test(String(transitId || ''))) {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid transitId' });
    }
    if ((projectId === undefined || projectId === null || projectId === '') || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }

    // 定位来源企业源（暂存对象所在地）：优先隧道注入的 sourceId，回退默认企业源
    const { resolveSource, getDefaultEnterpriseSource } = await import('../service/sources');
    const sourceIdHeader = String(request.headers['x-relay-source-id'] || '');
    const source = (sourceIdHeader ? await resolveSource(sourceIdHeader) : null)
      || await getDefaultEnterpriseSource();
    if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
      return reply.code(500).send({ code: 500, data: null, message: 'NO_ENTERPRISE_SESSION' });
    }

    let root: string;
    try {
      root = await resolveProjectRoot(Number(projectId));
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }
    // 目标必须落在项目内：中继请求走严格解析（不给绝对路径直用分支任何机会），
    // 并对「最近已存在父目录」做软链校验，防止目录软链把字节写到磁盘其它位置
    let resolvedPath: string;
    try {
      resolvedPath = resolveScopedPath(request, root, String(filePath));
      validateCreationWithinProject(root, resolvedPath);
    } catch (err: any) {
      return reply.code(403).send({ code: 403, data: null, message: err?.message || 'Invalid path' });
    }
    if (fsSync.existsSync(resolvedPath) && overwrite === false) {
      return reply.code(409).send({ code: 409, data: null, message: 'File already exists' });
    }

    const fwd = new AbortController();
    const timeout = setTimeout(() => fwd.abort(new Error('timeout')), TRANSIT_PULL_TIMEOUT_MS);
    try {
      const downloadUrl = `${source.baseUrl.replace(/\/+$/, '')}/api/relay/file-transit/${encodeURIComponent(String(transitId))}`;
      const resp = await fetch(downloadUrl, {
        headers: { 'Authorization': `Bearer ${source.credential}` },
        signal: fwd.signal,
      });
      if (!resp.ok) {
        return reply.code(502).send({ code: 502, data: null, message: `Transit download failed (${resp.status})` });
      }
      const declared = Number(resp.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > MAX_TRANSIT_FILE_BYTES) {
        return reply.code(413).send({ code: 413, data: null, message: 'File too large for transit (max 50MB)' });
      }
      const buffer = Buffer.from(await resp.arrayBuffer());
      if (buffer.length === 0) {
        return reply.code(502).send({ code: 502, data: null, message: 'Transit payload is empty' });
      }
      if (buffer.length > MAX_TRANSIT_FILE_BYTES) {
        return reply.code(413).send({ code: 413, data: null, message: 'File too large for transit (max 50MB)' });
      }
      await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
      await fs.writeFile(resolvedPath, new Uint8Array(buffer));
      const stat = await fs.stat(resolvedPath);
      return {
        code: 0,
        data: {
          transitId: String(transitId),
          // 返回项目内相对路径：调用方（远端浏览器）据此刷新文件树，不泄露本机绝对路径
          path: path.relative(root, resolvedPath).split(path.sep).join('/'),
          fileName: path.basename(resolvedPath),
          size: stat.size,
          mtimeMs: Math.round(stat.mtimeMs),
        },
        message: '',
      };
    } catch (err: any) {
      return reply.code(502).send({ code: 502, data: null, message: `Enterprise unreachable: ${err?.message || err}` });
    } finally {
      clearTimeout(timeout);
    }
  });
}