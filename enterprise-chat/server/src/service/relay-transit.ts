import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { createHash, randomBytes } from 'crypto';
import { DATA_DIR } from '../constants/paths';

/**
 * Relay 文件云中转暂存层（docs 第 6.5 / 8.3 节）：
 * - 桌面端把文件经 HTTPS multipart 上传到这里暂存，调用方随后用 transitId 直接取回；
 * - 临时文件不落库（无新表）：每个 transit 一个文件 + 一个 sidecar JSON（元数据）；
 * - transitId 由源文件身份（设备 + 项目 + 项目内路径）**确定性派生**，所以同一文件的
 *   预览天然收敛到同一个暂存对象：既不重复占空间，也让「源文件是否变过」可判定；
 * - TTL（默认 1 小时）为**滑动过期**：每次取回都续期，关掉预览后无人再取则自动清掉。
 */

const TRANSIT_DIR = path.join(DATA_DIR, 'relay-transit');
/**
 * 整目录打包（HTML 预览的子资源，docs 8.3 边界① / 14.2 A#7）的根目录。
 * 与单文件暂存分目录：bundle 是「一个目录一棵树」，单文件是「一个 UUID 一个 blob」，
 * 生命周期与清理策略相同（同一套 TTL + 定时扫描），但路径形状不能混在一起。
 */
const BUNDLE_DIR = path.join(TRANSIT_DIR, 'bundles');
const TRANSIT_TTL_MS = 60 * 60 * 1000; // 1 小时
const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
/** 滑动续期写盘节流：预览期间同一对象可能被高频取回，没必要每次都改 sidecar */
const TOUCH_THROTTLE_MS = 5 * 60 * 1000;

/** transitId 必须是 UUID：既是下载凭证，也防路径穿越 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TransitMeta {
    transitId: string;
    /** 上传时桌面端 JWT 的账号 id，下载时同账号校验 */
    userId: string;
    fileName: string;
    contentType: string;
    size: number;
    createdAt: string;
    expiresAt: string;
    /** 上次滑动续期时间（写盘节流依据） */
    refreshedAt?: string;
    // ── 源文件归属：幂等判定与审计依据（记在 sidecar，不参与存储路径分层） ──
    // 设备维度已经由 transitId（= deriveTransitId(deviceId, ...)）隐含，不再单列字段
    srcProjectId?: number;
    /** 项目内相对路径（不是桌面端绝对路径：跨设备唯一，且不额外泄露用户目录） */
    srcFilePath?: string;
    /** 上传时源文件 mtime（毫秒），用于判断暂存副本是否已经陈旧 */
    srcMtimeMs?: number;
}

function assertValidTransitId(transitId: string): void {
    if (!UUID_RE.test(transitId)) {
        throw new Error('Invalid transitId');
    }
}

/**
 * 由源文件身份派生确定性 transitId（RFC4122 v5 形状的 sha1 摘要）。
 * 刻意保持「合法 UUID」形状：UUID_RE 的路径穿越防护不需要为此放宽。
 * key 只含源身份、**不含 mtime** —— 源文件改动后派生出的仍是同一个
 * transitId，重传时直接覆盖旧暂存对象，不会留下孤儿副本。
 */
export function deriveTransitId(deviceId: string, projectId: number, filePath: string): string {
    const digest = createHash('sha1')
        .update(`relay-transit:v1\n${deviceId}\n${projectId}\n${filePath}`)
        .digest();
    const b = digest.subarray(0, 16);
    b[6] = (b[6] & 0x0f) | 0x50; // version = 5
    b[8] = (b[8] & 0x3f) | 0x80; // RFC4122 variant
    // subarray 是同一块内存的视图，改写后直接取 digest 的前 16 字节十六进制
    const hex = digest.toString('hex').slice(0, 32);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function sidecarPath(transitId: string): string {
    assertValidTransitId(transitId);
    return path.join(TRANSIT_DIR, `${transitId}.json`);
}

function dataPath(transitId: string): string {
    assertValidTransitId(transitId);
    return path.join(TRANSIT_DIR, transitId);
}

/** 下载数据文件路径（路由层用；非法 transitId 直接抛错防路径穿越） */
export function resolveTransitDataPath(transitId: string): string {
    return dataPath(transitId);
}

/** 桌面端上传暂存：写文件 + sidecar 元数据（同一 transitId 覆盖即刷新缓存） */
export async function saveTransitFile(input: {
    transitId: string;
    userId: string;
    fileName: string;
    contentType: string;
    data: Buffer;
    srcProjectId?: number;
    srcFilePath?: string;
    srcMtimeMs?: number;
}): Promise<TransitMeta> {
    assertValidTransitId(input.transitId);
    await fsp.mkdir(TRANSIT_DIR, { recursive: true });
    const now = Date.now();
    const meta: TransitMeta = {
        transitId: input.transitId,
        userId: input.userId,
        fileName: input.fileName,
        contentType: input.contentType || 'application/octet-stream',
        size: input.data.length,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + TRANSIT_TTL_MS).toISOString(),
        refreshedAt: new Date(now).toISOString(),
        srcProjectId: input.srcProjectId,
        srcFilePath: input.srcFilePath,
        srcMtimeMs: input.srcMtimeMs,
    };
    // 先写数据文件再写 sidecar：下载路由以 sidecar 存在为准，避免读到半个文件
    await fsp.writeFile(dataPath(input.transitId), input.data as NodeJS.ArrayBufferView);
    await fsp.writeFile(sidecarPath(input.transitId), JSON.stringify(meta, null, 2), 'utf-8');
    return meta;
}

/** 读取 transit 元数据；不存在 / 已过期 / 数据文件缺失 → null */
export async function getTransitMeta(transitId: string): Promise<TransitMeta | null> {
    try {
        assertValidTransitId(transitId);
        const raw = await fsp.readFile(sidecarPath(transitId), 'utf-8');
        const meta = JSON.parse(raw) as TransitMeta;
        if (Date.now() > new Date(meta.expiresAt).getTime()) return null;
        // 数据文件必须同时存在（防读到只有 sidecar 的半成品）
        await fsp.access(dataPath(transitId));
        return meta;
    } catch {
        return null;
    }
}

/**
 * 滑动续期：把 expiresAt 推到 now + TTL，让「正在被预览」的文件不被清理掉。
 * 默认按 TOUCH_THROTTLE_MS 节流写盘（预览面板反复刷新时几乎零开销）；
 * 命中缓存复用（notModified）时用 force=true 强制续期。
 */
export async function touchTransit(transitId: string, force = false): Promise<void> {
    try {
        const raw = await fsp.readFile(sidecarPath(transitId), 'utf-8');
        const meta = JSON.parse(raw) as TransitMeta;
        const now = Date.now();
        const lastTouch = meta.refreshedAt ? new Date(meta.refreshedAt).getTime() : 0;
        if (!force && now - lastTouch < TOUCH_THROTTLE_MS) return;
        meta.expiresAt = new Date(now + TRANSIT_TTL_MS).toISOString();
        meta.refreshedAt = new Date(now).toISOString();
        await fsp.writeFile(sidecarPath(transitId), JSON.stringify(meta, null, 2), 'utf-8');
    } catch {
        // sidecar 缺失/损坏：不阻断取回流程，外层已按 getTransitMeta 结果判定存在性
    }
}

/**
 * 允许 inline 渲染的类型白名单（docs 8.3）：只放行「浏览器原生渲染且不执行脚本」的类型。
 * 明确排除 text/html（同源脚本即 XSS）与 image/svg+xml（SVG 可内嵌 <script>），
 * 其余一律回落 attachment。配合下载处的 X-Content-Type-Options: nosniff，
 * 防止「声明为 png、内容实为 html」的嗅探绕过。
 */
const INLINE_SAFE_RE = /^image\/(png|jpe?g|gif|webp|bmp|avif|tiff)$|^application\/pdf$|^text\/plain$/i;

export function isInlineSafeType(contentType: string): boolean {
    const base = String(contentType || '').split(';')[0].trim();
    return INLINE_SAFE_RE.test(base);
}

/** 扫描暂存目录删除过期 transit（sidecar 缺失的孤儿文件按 mtime 判断） */
export async function cleanupExpiredTransits(): Promise<void> {
    let entries: fs.Dirent[];
    try {
        entries = await fsp.readdir(TRANSIT_DIR, { withFileTypes: true });
    } catch {
        return; // 目录不存在：还没有任何 transit
    }
    const now = Date.now();
    for (const entry of entries) {
        const full = path.join(TRANSIT_DIR, entry.name);
        try {
            if (entry.name.endsWith('.json')) {
                // sidecar：过期则连同数据文件一起删
                const meta = JSON.parse(await fsp.readFile(full, 'utf-8')) as TransitMeta;
                if (now > new Date(meta.expiresAt).getTime()) {
                    await fsp.unlink(full).catch(() => { });
                    await fsp.unlink(dataPath(meta.transitId)).catch(() => { });
                }
            } else if (UUID_RE.test(entry.name)) {
                // 数据文件：sidecar 已被清理的孤儿，按 mtime 判断
                const stat = await fsp.stat(full);
                if (now - stat.mtimeMs > TRANSIT_TTL_MS) {
                    await fsp.unlink(full).catch(() => { });
                    await fsp.unlink(sidecarPath(entry.name)).catch(() => { });
                }
            }
        } catch {
            // 单个文件异常不影响其他清理
        }
    }
    await cleanupExpiredBundles();
}

/** 进程启动时挂载定时清理（不阻塞启动、不阻止退出） */
export function startRelayTransitCleanup(): void {
    const timer = setInterval(() => { void cleanupExpiredTransits(); }, CLEANUP_INTERVAL_MS);
    timer.unref();
}

// ── 整目录打包（HTML 预览子资源，docs 8.3 边界① / 14.2 A#7） ──────────────────

export interface BundleFileEntry {
    size: number;
    contentType: string;
    /** 上传时源文件 mtime（毫秒），供下次打包复用 */
    mtimeMs?: number;
}

/**
 * 一个 bundle = 「某设备某项目里的某个目录」的一份镜像：
 * 目录树落在 `bundles/<bundleId>/f/<相对路径>`，元数据落在同名 sidecar。
 */
export interface BundleMeta {
    bundleId: string;
    userId: string;
    srcProjectId?: number;
    /** 打包根目录（项目内相对路径；'' = 项目根） */
    srcDirPath: string;
    createdAt: string;
    expiresAt: string;
    refreshedAt?: string;
    /**
     * bundle 作用域的取回凭证（22 字符 base64url，随 bundle 一起过期）。
     *
     * 不直接用调用方的会话 JWT：一是 JWT 长达数百字符，会撞上 Fastify
     * `maxParamLength`（默认 100）导致路由根本匹配不上；二是子资源 URL 会进
     * 访问日志、浏览器历史与 Referer，把 30 天有效期的会话凭证暴露在
     * 全部 API 面上。这里换成「只对这一个 bundle 有效」的不透明 token。
     */
    accessToken?: string;
    files: Record<string, BundleFileEntry>;
}

/** bundle 内相对路径的段数与总长上限：挡掉异常深的目录树与超长 URL */
const BUNDLE_MAX_SEGMENTS = 16;
const BUNDLE_MAX_PATH_LENGTH = 1000;

/**
 * 由「设备 + 项目 + 目录」派生确定性 bundleId（规则同 deriveTransitId）：
 * 同一目录重复打包收敛到同一份镜像，不会攒副本。
 */
export function deriveBundleId(deviceId: string, projectId: number, dirPath: string): string {
    const digest = createHash('sha1')
        .update(`relay-bundle:v1\n${deviceId}\n${projectId}\n${dirPath}`)
        .digest();
    const b = digest.subarray(0, 16);
    b[6] = (b[6] & 0x0f) | 0x50;
    b[8] = (b[8] & 0x3f) | 0x80;
    const hex = digest.toString('hex').slice(0, 32);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function assertValidBundleId(bundleId: string): void {
    if (!UUID_RE.test(bundleId)) throw new Error('Invalid bundleId');
}

/**
 * 归一化 bundle 内的相对路径：统一分隔符、去掉首尾斜杠；
 * 含 `.`/`..`、控制字符或段数/总长超限一律拒绝（返回 null，由路由层转 404）。
 */
export function normalizeBundleRelPath(raw: string): string | null {
    const s = String(raw || '').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
    if (!s || s.length > BUNDLE_MAX_PATH_LENGTH) return null;
    const parts = s.split('/').filter(Boolean);
    if (!parts.length || parts.length > BUNDLE_MAX_SEGMENTS) return null;
    for (const p of parts) {
        if (p === '.' || p === '..') return null;
        if (/[\x00-\x1f:*?"<>|]/.test(p)) return null;
    }
    return parts.join('/');
}

function bundleSidecarPath(bundleId: string): string {
    assertValidBundleId(bundleId);
    return path.join(BUNDLE_DIR, `${bundleId}.json`);
}

/** bundle 内某个相对路径对应的磁盘路径（越界即抛错，绝不落到 bundle 目录之外） */
export function resolveBundleFilePath(bundleId: string, relPath: string): string {
    const norm = normalizeBundleRelPath(relPath);
    if (!norm) throw new Error('Invalid bundle path');
    const dir = path.join(BUNDLE_DIR, bundleId, 'f');
    const full = path.resolve(dir, norm);
    if (full !== dir && !full.startsWith(dir + path.sep)) throw new Error('Invalid bundle path');
    return full;
}

async function readBundleMeta(bundleId: string): Promise<BundleMeta | null> {
    try {
        assertValidBundleId(bundleId);
        const meta = JSON.parse(await fsp.readFile(bundleSidecarPath(bundleId), 'utf-8')) as BundleMeta;
        if (Date.now() > new Date(meta.expiresAt).getTime()) return null;
        return meta;
    } catch {
        return null;
    }
}

async function writeBundleMeta(meta: BundleMeta): Promise<void> {
    await fsp.writeFile(bundleSidecarPath(meta.bundleId), JSON.stringify(meta, null, 2), 'utf-8');
}

/**
 * 桌面端上传 bundle 内的单个文件：写 `bundles/<id>/f/<relPath>` 并登记进 sidecar。
 * 同尺寸视为未改动（不重写磁盘），与单文件 transit 的幂等口径一致。
 */
export async function saveBundleFile(input: {
    bundleId: string;
    userId: string;
    relPath: string;
    contentType: string;
    data: Buffer;
    srcProjectId?: number;
    srcDirPath?: string;
    mtimeMs?: number;
}): Promise<{ reused: boolean }> {
    assertValidBundleId(input.bundleId);
    const norm = normalizeBundleRelPath(input.relPath);
    if (!norm) throw new Error('Invalid bundle path');
    const target = resolveBundleFilePath(input.bundleId, norm);
    const now = Date.now();
    const meta = (await readBundleMeta(input.bundleId)) || {
        bundleId: input.bundleId,
        userId: input.userId,
        srcProjectId: input.srcProjectId,
        srcDirPath: typeof input.srcDirPath === 'string' ? input.srcDirPath.slice(0, 1000) : '',
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + TRANSIT_TTL_MS).toISOString(),
        refreshedAt: new Date(now).toISOString(),
        accessToken: randomBytes(16).toString('base64url'),
        files: {},
    };
    let reused = false;
    try {
        const stat = await fsp.stat(target);
        reused = stat.size === input.data.length;
    } catch { /* 首次写入 */ }
    if (!reused) {
        await fsp.mkdir(path.dirname(target), { recursive: true });
        await fsp.writeFile(target, input.data as NodeJS.ArrayBufferView);
    }
    meta.files[norm] = {
        size: input.data.length,
        contentType: input.contentType || 'application/octet-stream',
        mtimeMs: input.mtimeMs,
    };
    // 任一文件仍在被写入即整体续期：bundle 是「一荣俱荣」的目录镜像
    meta.expiresAt = new Date(now + TRANSIT_TTL_MS).toISOString();
    meta.refreshedAt = new Date(now).toISOString();
    await writeBundleMeta(meta);
    return { reused };
}

/**
 * 取 bundle 内的一个文件：路径归一化 + 越界防护 + 过期判定。
 * sidecar 缺失时按扩展名兜底 content-type（写入顺序保证 sidecar 最后落盘，正常不会缺）。
 */
export async function getBundleFile(bundleId: string, relPath: string): Promise<{
    filePath: string;
    contentType: string;
    size: number;
} | null> {
    const meta = await readBundleMeta(bundleId);
    if (!meta) return null;
    let filePath: string;
    try {
        filePath = resolveBundleFilePath(bundleId, relPath);
    } catch {
        return null;
    }
    try {
        const stat = await fsp.stat(filePath);
        if (!stat.isFile()) return null;
        const norm = normalizeBundleRelPath(relPath) as string;
        return {
            filePath,
            size: stat.size,
            contentType: meta.files[norm]?.contentType || guessBundleContentType(path.basename(norm)),
        };
    } catch {
        return null;
    }
}

/** bundle 的目录清单（前端据此判断要不要重新打包、以及 base 路径落在哪） */
export async function getBundleManifest(bundleId: string): Promise<BundleMeta | null> {
    return readBundleMeta(bundleId);
}

/**
 * 取（必要时签发）bundle 的取回凭证。
 *
 * 空目录不会触发任何 `saveBundleFile`，所以 transit-dir 路由在打包命令返回后先经
 * 这里补一个 shell sidecar，保证 `basePath` 始终可用；旧版本遗留的无 token sidecar
 * 也在此一次性补齐。
 */
export async function issueBundleAccessToken(bundleId: string, userId: string, srcProjectId?: number, srcDirPath = ''): Promise<string | null> {
    try {
        assertValidBundleId(bundleId);
        const now = Date.now();
        let meta = await readBundleMeta(bundleId);
        if (!meta) {
            await fsp.mkdir(path.join(BUNDLE_DIR, bundleId, 'f'), { recursive: true });
            meta = {
                bundleId,
                userId,
                srcProjectId,
                srcDirPath,
                createdAt: new Date(now).toISOString(),
                expiresAt: new Date(now + TRANSIT_TTL_MS).toISOString(),
                refreshedAt: new Date(now).toISOString(),
                accessToken: randomBytes(16).toString('base64url'),
                files: {},
            };
            await writeBundleMeta(meta);
            return meta.accessToken || null;
        }
        if (meta.userId !== userId) return null;
        if (!meta.accessToken) {
            meta.accessToken = randomBytes(16).toString('base64url');
            await writeBundleMeta(meta);
        }
        return meta.accessToken;
    } catch {
        return null;
    }
}

/** 滑动续期：口径同 touchTransit（节流写盘，避免预览期间频繁改 sidecar） */
export async function touchBundle(bundleId: string, force = false): Promise<void> {
    try {
        const meta = await readBundleMeta(bundleId);
        if (!meta) return;
        const now = Date.now();
        const lastTouch = meta.refreshedAt ? new Date(meta.refreshedAt).getTime() : 0;
        if (!force && now - lastTouch < TOUCH_THROTTLE_MS) return;
        meta.expiresAt = new Date(now + TRANSIT_TTL_MS).toISOString();
        meta.refreshedAt = new Date(now).toISOString();
        await writeBundleMeta(meta);
    } catch {
        // sidecar 缺失/损坏：不阻断取回
    }
}

/** 预览类资源的常见扩展名；不在表内一律 octet-stream（配合 nosniff 不嗅探） */
export function guessBundleContentType(fileName: string): string {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    const map: Record<string, string> = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
        webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
        css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json',
        txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', xml: 'application/xml',
        pdf: 'application/pdf', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
        otf: 'font/otf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg',
        wasm: 'application/wasm',
    };
    return map[ext] || 'application/octet-stream';
}

/** 清理过期 bundle：sidecar 过期即整棵目录树删除（目录条目本身在 TRANSIT_DIR 扫描中被跳过） */
async function cleanupExpiredBundles(): Promise<void> {
    let entries: fs.Dirent[];
    try {
        entries = await fsp.readdir(BUNDLE_DIR, { withFileTypes: true });
    } catch {
        return;
    }
    const now = Date.now();
    for (const entry of entries) {
        if (!entry.name.endsWith('.json')) continue;
        const sidecar = path.join(BUNDLE_DIR, entry.name);
        try {
            const meta = JSON.parse(await fsp.readFile(sidecar, 'utf-8')) as BundleMeta;
            if (now <= new Date(meta.expiresAt).getTime()) continue;
            await fsp.rm(path.join(BUNDLE_DIR, meta.bundleId), { recursive: true, force: true });
            await fsp.unlink(sidecar).catch(() => { });
        } catch {
            // 单个 bundle 异常不影响其他清理
        }
    }
}
