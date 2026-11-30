import request from 'chat-list/utils/request';
import { getLocalStore, getToken, USER_TOKEN } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Relay 作用域（docs 第 5/6 节）：企业端 Web / 未来手机端在操作「电脑端项目」时，
 * 把项目执行面相关的请求（project/agent-loop/history/file/chat_proxy 等）封装进
 * POST /api/relay/device/:id/exec，经企业服中继下发到对应桌面端；账号/模型/
 * 设备管理等其余请求仍直连企业服。
 *
 * 与 desk 构建的 backend-scope（packages/chat-list/service/backend-scope.ts）
 * 互相独立：本模块不依赖 desk 专属实现，desk 构建也不会激活 desktop 项目，
 * 因此对现有桌面端行为零影响。
 */

/** 桌面端解析 LLM 时使用的 sourceId 别名：desk resolveSource('enterprise') = 默认企业源 */
export const DESKTOP_LLM_SOURCE_ID = 'enterprise';

export interface RelayScopeState {
    deviceId: string;
    deviceName: string;
}

export interface RelayDevice {
    id?: number;
    deviceId: string;
    deviceName: string;
    platform: string;
    appVersion?: string;
    online: boolean;
    authorizedAt?: string;
    lastOnlineAt?: string;
}

let activeRelayScope: RelayScopeState | null = null;

const RELAY_SCOPE_EVENT = 'relay_scope_changed';

/** 作用域写入时的账号指纹（独立键，不与 current_project 的多个写入方耦合） */
const SCOPE_OWNER_KEY = 'relay_scope_owner';

/**
 * 当前登录账号指纹：直接从 localStorage 的企业 JWT 里同步解出 payload。
 * 服务端 exec 的归属校验用的就是同一个 userId，口径对齐才能提前拦住。
 * 取不到（未登录 / 非 JWT / 字段缺失）返回空串，调用方按「不判定」处理。
 */
function currentAccountFingerprint(): string {
    try {
        const token = getLocalStore(USER_TOKEN) || '';
        const payload = token.split('.')[1];
        if (!payload) return '';
        const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        const json = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
        return String(json?.userId ?? json?.email ?? '');
    } catch {
        return '';
    }
}

export function getActiveRelayScope(): RelayScopeState | null {
    return activeRelayScope;
}

function setRelayScope(scope: RelayScopeState | null): void {
    activeRelayScope = scope;
    if (typeof window !== 'undefined') {
        // 记录作用域归属账号，供换账号登录后恢复时判定（见 restoreRelayScopeFromStorage）；
        // 解不出当前账号（未登录/非 JWT）时清掉旧指纹，宁可少拦不可错拦
        const fp = currentAccountFingerprint();
        if (scope && fp) localStorage.setItem(SCOPE_OWNER_KEY, fp);
        else localStorage.removeItem(SCOPE_OWNER_KEY);
        window.dispatchEvent(new CustomEvent(RELAY_SCOPE_EVENT, { detail: scope }));
    }
}

export function onRelayScopeChanged(handler: (scope: RelayScopeState | null) => void): () => void {
    if (typeof window === 'undefined') return () => { };
    window.addEventListener(RELAY_SCOPE_EVENT, (e) => handler((e as CustomEvent).detail));
    return () => window.removeEventListener(RELAY_SCOPE_EVENT, (e) => handler((e as CustomEvent).detail));
}

/** desktop 项目 → 中继作用域（非 desktop 项目返回 null = 正常直连企业服） */
export function resolveRelayScopeForProject(project: IProject | null | undefined): RelayScopeState | null {
    if (project?.backend === 'desktop' && project.deviceId) {
        return { deviceId: project.deviceId, deviceName: project.sourceLabel || project.name || 'Desktop' };
    }
    return null;
}

/** 切换项目时同步中继作用域（企业端 Web / 手机端共用入口） */
export function applyProjectRelayScope(project: IProject | null | undefined): void {
    setRelayScope(resolveRelayScopeForProject(project));
}

/** 启动时从 localStorage.current_project 恢复中继作用域 */
export function restoreRelayScopeFromStorage(): void {
    try {
        const raw = localStorage.getItem('current_project');
        if (!raw) {
            setRelayScope(null);
            return;
        }
        const project = JSON.parse(raw) as IProject;
        // 换账号防护：同一浏览器 / 同一企业端 Profile 下 localStorage 是共享的，
        // 上一个账号留下的 desktop 项目对当前账号并不存在授权（电脑只属于最后
        // 连接它的那个账号）。继续沿用会把白名单请求打到别人的电脑上，服务端
        // 按 presence 归属挡下 403，表现为「刚登录就报错 + 看不到项目列表」。
        if (project?.backend === 'desktop') {
            const fp = currentAccountFingerprint();
            const owner = localStorage.getItem(SCOPE_OWNER_KEY) || '';
            if (fp && owner && owner !== fp) {
                localStorage.removeItem('current_project');
                setRelayScope(null);
                return;
            }
        }
        applyProjectRelayScope(project);
    } catch {
        setRelayScope(null);
    }
}

/**
 * 当前登录账号是否**配对**了这台电脑（服务端设备列表里有这一行即为配对）。
 * 判定用配对关系而不是在线状态：列表的 online 已按「本账号的活动隧道」口径给出
 * （docs 6.4 / 14.2 A#10），离线多半只是电脑暂时没开机，不该因此清掉用户选好的电脑
 * 项目；而「这一行根本不存在」意味着配对属于别的账号（换账号残留 / 已被吊销），
 * 此时恢复出来的 desktop 项目只会一直报错，必须落回企业云端项目。
 * 返回 null = 列表请求本身失败（网络 / 服务异常），调用方应保持原状，
 * 不能把它当成「没配对」而误清掉用户选好的电脑端项目。
 *
 * 结果短暂缓存：URL 还原与项目列表加载两处都要判定，避免同一个页面初始化
 * 里反复打 /api/relay/devices（设备列表本身也在被轮询，5s 内视为同一快照）。
 */
let pairingSnapshot: { at: number; deviceIds: Set<string> } | null = null;

export async function isRelayDevicePaired(deviceId?: string): Promise<boolean | null> {
    if (!deviceId) return false;
    if (!pairingSnapshot || Date.now() - pairingSnapshot.at > 5_000) {
        try {
            const res: any = await request.get('/api/relay/devices');
            const list: RelayDevice[] = Array.isArray(res) ? res : (res?.data || []);
            pairingSnapshot = { at: Date.now(), deviceIds: new Set(list.map((d) => d.deviceId)) };
        } catch {
            // 失败不缓存：下一次判定重新请求，避免一次抖动把「没配对」固化 5 秒
            return null;
        }
    }
    return pairingSnapshot.deviceIds.has(deviceId);
}

/** 临时把作用域切到某台设备执行一个异步操作（列表拉取等），结束后还原 */
export async function withRelayScope<T>(scope: RelayScopeState, fn: () => Promise<T>): Promise<T> {
    const prev = activeRelayScope;
    setRelayScope(scope);
    try {
        return await fn();
    } finally {
        setRelayScope(prev);
    }
}

/**
 * 当前项目是否为电脑端项目（供没有 React 上下文的读取点判断）。
 *
 * 活动作用域 `RelayScopeState` 只有 deviceId，拿不到 projectId，而 transit 请求
 * 必须同时带两者；这里直接读 localStorage.current_project —— 它正是 `applyProjectRelayScope`
 * 恢复作用域时用的同一份事实源，也等于文件树当前展示的项目。
 * 非桌面项目返回 null（调用方保持原有的直连企业服读法）。
 */
export function getDesktopPreviewProject(): { deviceId: string; id: number } | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem('current_project');
        if (!raw) return null;
        const project = JSON.parse(raw) as IProject;
        if (project?.backend !== 'desktop' || !project.deviceId) return null;
        const id = Number(project.id);
        if (!Number.isFinite(id)) return null;
        return { deviceId: project.deviceId, id };
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------------------
// 中继执行协议封装（HTTP-over-WS 信封，协议见 docs 第 6.3 节）
// ---------------------------------------------------------------------------

export interface RelayExecEnvelope {
    reqId: string;
    method: string;
    path: string;
    headers: Record<string, string>;
    bodyBase64?: string;
}

export function encodeUtf8Base64(str: string): string {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
}

let relayReqCounter = 0;

export function buildExecEnvelope(
    method: string,
    path: string,
    headers: Record<string, string> = {},
    bodyStr?: string,
): RelayExecEnvelope {
    relayReqCounter += 1;
    return {
        reqId: `web-${Date.now()}-${relayReqCounter}`,
        method,
        path,
        headers,
        bodyBase64: bodyStr !== undefined ? encodeUtf8Base64(bodyStr) : undefined,
    };
}

/**
 * 桌面端执行面相关的请求前缀白名单：命中才经中继转发，其余（账号/模型/设备
 * 管理等）保持直连企业服。白名单制可避免把企业侧用户数据误路由到电脑。
 * 注意：/api/project 不在白名单内 —— getProjects / getDefaultProject 等
 * 项目管理接口必须留在企业服，否则中继作用域激活时云端项目列表会被劫持成
 * 桌面端列表（表现为云端项目消失 + 桌面项目重复）。桌面端设备的项目列表
 * 通过 relayExecJson 显式调用 /api/project/get_projects，不依赖白名单。
 */
const RELAY_ROUTED_PREFIXES = [
    '/api/agent-loop',
    '/api/agent/',
    '/api/history',
    '/api/file',
    '/api/chat_proxy',
    '/api/message',
    '/api/workspace',
    '/api/skill',
    '/api/skillhub',
    '/api/wiki',
    '/api/pandoc',
];

export function isRelayRoutedPath(url: string): boolean {
    return RELAY_ROUTED_PREFIXES.some(
        (p) => url === p || url.startsWith(`${p}/`) || url.startsWith(`${p}?`),
    );
}

/**
 * 电脑端项目的 LLM 来源：agent-loop / chat_proxy 请求体注入 sourceId 别名，
 * 桌面端会用其「默认企业源」转发到企业服 chat_proxy（机制已存在，
 * 见 desk-chat server chat-proxy.ts / services/agent-loop/llm.ts）。
 */
function injectDesktopLlmSource(path: string, bodyStr?: string): string | undefined {
    if (!bodyStr) return bodyStr;
    try {
        const parsed = JSON.parse(bodyStr);
        if (path.startsWith('/api/agent-loop/') && parsed.modelSourceId === undefined) {
            parsed.modelSourceId = DESKTOP_LLM_SOURCE_ID;
        }
        if (path.startsWith('/api/chat_proxy') && parsed.sourceId === undefined) {
            parsed.sourceId = DESKTOP_LLM_SOURCE_ID;
        }
        return JSON.stringify(parsed);
    } catch {
        return bodyStr;
    }
}

/** 为 request 层准备中继改写（request.ts 调用）：返回 null 表示不走中继 */
export function rewriteToRelayExec(
    url: string,
    method: string | undefined,
    body: any,
): { url: string; method: string; body?: string } | null {
    const scope = getActiveRelayScope();
    if (!scope) return null;
    if (url.startsWith('http')) return null; // 绝对地址不劫持
    if (!isRelayRoutedPath(url)) return null;
    if (body instanceof FormData) return null; // multipart 上传 Phase 1 不经中继

    const upper = (method || 'GET').toUpperCase();
    const bodyStr = typeof body === 'string'
        ? body
        : (body === undefined || body === null ? (upper === 'GET' || upper === 'HEAD' ? undefined : JSON.stringify({})) : JSON.stringify(body));
    const envelope = buildExecEnvelope(
        upper,
        url,
        bodyStr !== undefined ? { 'Content-Type': 'application/json' } : {},
        injectDesktopLlmSource(url, bodyStr),
    );
    return {
        url: `/api/relay/device/${encodeURIComponent(scope.deviceId)}/exec`,
        method: 'POST',
        body: JSON.stringify(envelope),
    };
}

// ---------------------------------------------------------------------------
// 设备管理 API（手机端未来直接复用同一组接口）
// ---------------------------------------------------------------------------

export async function listRelayDevices(): Promise<RelayDevice[]> {
    try {
        const res: any = await request.get('/api/relay/devices');
        return Array.isArray(res) ? res : (res?.data || []);
    } catch (e) {
        console.error('listRelayDevices failed:', e);
        return [];
    }
}

export async function renameRelayDevice(deviceId: string, deviceName: string): Promise<void> {
    await request.post(`/api/relay/device/${encodeURIComponent(deviceId)}`, { deviceName });
}

export async function revokeRelayDevice(deviceId: string): Promise<void> {
    // request 类无 del 便捷方法，直接用 interceptFetch 携带 DELETE
    await request.interceptFetch(`/api/relay/device/${encodeURIComponent(deviceId)}`, { method: 'DELETE' } as any);
}

/** 不切全局作用域，直接对某台设备做一次 JSON 中继请求（拉取电脑端项目列表等） */
export async function relayExecJson<T = any>(deviceId: string, method: string, path: string, body?: any): Promise<T> {
    const upper = method.toUpperCase();
    const bodyStr = body !== undefined ? JSON.stringify(body) : (upper === 'GET' ? undefined : JSON.stringify({}));
    const envelope = buildExecEnvelope(upper, path, bodyStr !== undefined ? { 'Content-Type': 'application/json' } : {}, bodyStr);
    const res: any = await request.post(`/api/relay/device/${encodeURIComponent(deviceId)}/exec`, envelope);
    return res as T;
}

/** 电脑端项目打标（合并进项目列表时附加 scope 信息） */
export function tagDesktopProjects(rows: any[], device: RelayDevice): IProject[] {
    return (rows || []).map((p) => ({
        ...p,
        backend: 'desktop' as const,
        deviceId: device.deviceId,
        sourceLabel: device.deviceName,
        // 默认项目行由桌面端 handler 读时合成（isDefault 标记）；旧版桌面端没带
        // 标记，按 id===0 补上，保证下游只看 isDefault 就能判断。
        isDefault: p.isDefault === true || p.id === 0,
    }));
}

/**
 * 保证列表里有「这台电脑的默认项目」这一行。
 *
 * 新版桌面端已在 get_projects handler 里读时合成（单一事实源在电脑本机），
 * 这里只为旧版兜底：显式中继取一次 /api/project/default_project 的真值补成首行；
 * 取不到（离线 / 无此路由）也补一行，名字留空由 UI 侧走 i18n 标签。
 * 默认项目始终不落企业服库 —— 中继是纯传输层，见 docs 6.4。
 */
export async function ensureDesktopDefaultProject(rows: IProject[], device: RelayDevice): Promise<IProject[]> {
    if (rows.some((p) => p.id === 0)) return rows;
    let config: { name?: string; path?: string } = {};
    try {
        config = await relayExecJson(device.deviceId, 'GET', '/api/project/default_project') || {};
    } catch {
        /* 旧版无该路由或设备离线：仍补一行，保证「默认项目」在列表里可见可切 */
    }
    const defaultRow: IProject = {
        id: 0,
        name: config?.name || '',
        email: '',
        storage: 'local',
        path: config?.path || '',
        isDefault: true,
        backend: 'desktop',
        deviceId: device.deviceId,
        sourceLabel: device.deviceName,
    };
    return [defaultRow, ...rows];
}

// ---------------------------------------------------------------------------
// 文件云中转（docs 第 6.5 节）：文件字节不经中继 WS
// ---------------------------------------------------------------------------

export interface RelayTransitFile {
    transitId: string;
    fileName: string;
    size?: number;
    contentType?: string;
    /** 源文件未变、直接复用已暂存副本（本轮零字节传输） */
    reused?: boolean;
    /** 企业服下载路径（不带 token），如 /api/relay/file-transit/:transitId */
    downloadPath: string;
}

/**
 * 进行中的中转请求：同一文件的并发预览（缩略图 + 大图 + iframe 同时挂载）
 * 只下发一次指令。刻意不做正向缓存——transitId 已由企业服按源文件身份派生，
 * 重复请求本身就是一次廉价的小 JSON 往返（且带回 reused 标记），
 * 缓存 URL 反而会在源文件改动后拿旧内容。
 */
const transitInflight = new Map<string, Promise<RelayTransitFile>>();

/**
 * 触发一次文件云中转：企业服把取文件指令经 exec 通道下发给桌面端，
 * 桌面端读本地文件后 HTTPS multipart 上传企业服暂存，返回取回信息。
 * 文件字节始终走 HTTPS，不经中继 WS。
 */
export function requestFileTransit(deviceId: string, projectId: number, filePath: string): Promise<RelayTransitFile> {
    const key = `${deviceId}:${projectId}:${filePath}`;
    const pending = transitInflight.get(key);
    if (pending) return pending;
    const task = (async (): Promise<RelayTransitFile> => {
        const res: any = await request.post(
            `/api/relay/device/${encodeURIComponent(deviceId)}/transit`,
            { projectId, filePath },
        );
        const data = res?.data || res;
        if (!data?.downloadPath) {
            throw new Error(res?.message || 'Transit request failed');
        }
        return data as RelayTransitFile;
    })();
    transitInflight.set(key, task);
    task.finally(() => {
        if (transitInflight.get(key) === task) transitInflight.delete(key);
    }).catch(() => { /* finally 链上的 rejection 由调用方处理 */ });
    return task;
}

/**
 * 把 transit 取回路径拼成绝对地址（系统下载器 / <img> / iframe / PDF 通吃）。
 * disposition=inline 只在企业服侧类型白名单命中时才真正生效，
 * HTML/SVG 等会被强制回落 attachment（防同源 XSS）。
 */
export function buildTransitFileUrl(
    downloadPath: string,
    opts?: { disposition?: 'inline' | 'attachment' },
): string {
    const token = getLocalStore(USER_TOKEN) || '';
    const sep = downloadPath.includes('?') ? '&' : '?';
    const disp = opts?.disposition ? `&disposition=${opts.disposition}` : '';
    // 中转下载永远发生在企业服。enter/desk 同源时 SHEET_CHAT_SITE 为空 → 沿用 origin，
    // 移动端 WebView 的 origin 是本地壳（capacitor://localhost），必须走绝对地址。
    const origin = SHEET_CHAT_SITE || window.location.origin;
    return `${origin}${downloadPath}${sep}token=${encodeURIComponent(token)}${disp}`;
}

export interface RelayDirBundle {
    bundleId: string;
    /** 可直接用作 HTML `<base href>` 的绝对 URL（凭证在路径里，末尾带 /） */
    baseHref: string;
    dirPath: string;
    files: number;
    totalBytes: number;
    /** 目录内未改动、本轮零字节上传 */
    reused: boolean;
    /** 触达打包预算（文件数/体积/深度上限）被截断：子资源可能不全 */
    truncated: boolean;
}

/** 同一目录的并发打包只下发一次（bundleId 由「设备+项目+目录」派生，本身幂等） */
const dirBundleInflight = new Map<string, Promise<RelayDirBundle>>();

/**
 * 整目录打包（docs 8.3 第 4 条 / 14.2 A#7）：让桌面端把 HTML 所在目录镜像到企业服，
 * 换取一个可以作为 `<base href>` 的 URL 前缀。预览 HTML 里的相对子资源（外链 CSS、
 * CSS 里的 url() 图片与字体、JS 里的 fetch、<img>/<script>）从此由浏览器原生解析，
 * 不必逐个改写属性——blob 文档没有可用的 base，这正是它此前渲染错乱的原因。
 */
export function requestDirBundle(
    project: { deviceId: string; id: number },
    dirPath: string,
): Promise<RelayDirBundle> {
    const key = `${project.deviceId}:${project.id}:${dirPath}`;
    const pending = dirBundleInflight.get(key);
    if (pending) return pending;
    const task = (async (): Promise<RelayDirBundle> => {
        const res: any = await request.post(
            `/api/relay/device/${encodeURIComponent(project.deviceId)}/transit-dir`,
            { projectId: project.id, dirPath },
        );
        const data = res?.data || res;
        if (!data?.bundleId || !data?.basePath) {
            throw new Error(res?.message || 'Directory bundle failed');
        }
        const origin = SHEET_CHAT_SITE || window.location.origin;
        // basePath 已含 bundle 作用域的取回凭证（不是会话 JWT）：凭证必须落在**路径**里，
        // `<base href="...?token=x">` 的查询串不参与相对 URL 解析（RFC 3986 §5.3）
        const baseHref = `${origin}${data.basePath}`;
        return {
            bundleId: data.bundleId,
            baseHref,
            dirPath: data.dirPath || dirPath,
            files: Number(data.files) || 0,
            totalBytes: Number(data.totalBytes) || 0,
            reused: !!data.reused,
            truncated: !!data.truncated,
        };
    })();
    dirBundleInflight.set(key, task);
    task.finally(() => {
        if (dirBundleInflight.get(key) === task) dirBundleInflight.delete(key);
    }).catch(() => { /* 失败由调用方呈现 */ });
    return task;
}

/** 电脑端项目文件下载：经云中转拿 downloadUrl，浏览器直连企业服拉文件流 */
export async function downloadDesktopFileViaTransit(
    project: { deviceId: string; id: number },
    filePath: string,
): Promise<void> {
    const info = await requestFileTransit(project.deviceId, project.id, filePath);
    const url = buildTransitFileUrl(info.downloadPath);
    const link = document.createElement('a');
    link.href = url;
    link.download = info.fileName || filePath.split('/').pop() || 'file';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

/** 电脑端项目文件的 inline 预览地址（图片/PDF/文本；其余类型企业服会回落下载） */
export async function getDesktopFilePreviewUrl(
    project: { deviceId: string; id: number },
    filePath: string,
): Promise<RelayTransitFile & { url: string }> {
    const info = await requestFileTransit(project.deviceId, project.id, filePath);
    return { ...info, url: buildTransitFileUrl(info.downloadPath, { disposition: 'inline' }) };
}

/**
 * 经云中转取回电脑端文件的字节（HTTPS，不经中继 WS）。
 * 预览面板用它替代 readBlob：后者命中的是 /api/file/* 中继白名单，会把文件
 * 字节塞进 exec 通道，与本节「大字节走 HTTPS 旁路」的约束相冲突。
 */
export async function fetchDesktopFileBlob(
    project: { deviceId: string; id: number },
    filePath: string,
): Promise<{ blob: Blob; fileName: string; contentType: string }> {
    const info = await requestFileTransit(project.deviceId, project.id, filePath);
    const resp = await fetch(buildTransitFileUrl(info.downloadPath));
    if (!resp.ok) {
        throw new Error(`Transit fetch failed (${resp.status})`);
    }
    const blob = await resp.blob();
    return {
        blob,
        fileName: info.fileName || filePath.split('/').pop() || 'file',
        contentType: info.contentType || blob.type || 'application/octet-stream',
    };
}

/**
 * 电脑端项目的文件写入：字节走云中转（docs 6.5 / 14.2 A#1）
 *
 * 若直接中继 `/api/file/write`，内容要 base64 膨胀 1.33 倍、在浏览器与桌面端各整块
 * 驻留一次，还要占用 exec 信令通道——与「文件字节不经中继 WS」的约束相冲突。改两段式：
 *   1) 浏览器 multipart `POST /api/relay/transit/stash`：企业服按「设备 + 项目 + 项目内
 *      路径」派生 transitId 暂存字节（与预览下载同一 ID 空间，重复上传自动收敛覆盖）；
 *   2) `POST /api/relay/device/:id/transit/pull`：指挥桌面端用企业源凭证 HTTPS 拉回并
 *      写入项目内路径，exec 通道里只有这条小 JSON 和它的结果。
 *
 * `/api/relay/*` 不在 RELAY_ROUTED_PREFIXES 白名单内，两个请求都天然直连企业服，
 * 不会被 rewriteToRelayExec 二次改写；stash 必须用裸 fetch，因为 request 层固定带
 * `Content-Type: application/json`，会破坏 multipart 边界。
 */
export async function writeDesktopFileViaTransit(
    project: { deviceId: string; id: number },
    filePath: string,
    blob: Blob,
    opts?: { overwrite?: boolean; fileName?: string },
): Promise<void> {
    const form = new FormData();
    form.append('file', blob, opts?.fileName || filePath.split('/').filter(Boolean).pop() || 'file');
    const query = new URLSearchParams({
        deviceId: project.deviceId,
        projectId: String(project.id),
        filePath,
    });
    const token = await getToken();
    const stashResp = await fetch(`${SHEET_CHAT_SITE}/api/relay/transit/stash?${query.toString()}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
    });
    const stashJson = await stashResp.json().catch(() => null);
    if (!stashResp.ok || !stashJson || stashJson.code !== 0) {
        throw new Error(stashJson?.message || `Transit stash failed (${stashResp.status})`);
    }
    // 指令下发本身很快，但桌面端要拉完 ≤50MB 字节再落盘，超时按企业服侧 300s 放宽
    await request.post(
        `/api/relay/device/${encodeURIComponent(project.deviceId)}/transit/pull`,
        { projectId: project.id, filePath, overwrite: opts?.overwrite !== false },
    );
}
