/**
 * service/wiki.ts — Wiki 前端服务
 *
 * 封装所有 Wiki 相关的 API 调用，供 UI 组件使用。
 */

import api from '@api/index';
import http from 'chat-list/utils/request';
import { ProjectSourceRef, resolveScopeForSourceRef } from 'chat-list/service/backend-scope';

// ─── 类型定义 ────────────────────────────────────────────────

export interface WikiPageEntry {
    path: string;
    title: string;
}

export interface WikiListData {
    initialized: boolean;
    index: WikiPageEntry[];
    entities: WikiPageEntry[];
    concepts: WikiPageEntry[];
    synthesis: WikiPageEntry[];
    stats: {
        totalPages: number;
        lastUpdate: string;
        pendingFiles: number;
    };
}

export interface IngestProgressEvent {
    phase: 'parsing' | 'llm' | 'writing' | 'complete' | 'error';
    message: string;
    file?: string;
    progress?: string;
    newPages?: string[];
    updatedPages?: string[];
    error?: string;
}

export interface JobState {
    status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
    progress: string;
    progressNum?: string;
    newPages?: string[];
    updatedPages?: string[];
    error?: string;
}

export interface LintReportData {
    dead_links: Array<{ file: string; broken_link: string; reason: string }>;
    orphan_pages: Array<{ file: string; last_updated: string }>;
    low_confidence: Array<{ file: string; fields: string[]; reason: string }>;
    index_inconsistencies: Array<{ issue: string }>;
    empty_fields: Array<{ file: string; fields: string[] }>;
    summary: string;
}

export interface WikiGraphNode {
    path: string;
    title: string;
    type: 'entities' | 'concepts' | 'synthesis' | 'root';
    degree: number;
}

export interface WikiGraphEdge {
    source: string;
    target: string;
}

export interface WikiGraphData {
    nodes: WikiGraphNode[];
    edges: WikiGraphEdge[];
}

// ═══════════════════════════════════════════════════════════════
//  API 方法
// ═══════════════════════════════════════════════════════════════

/**
 * 初始化 Wiki 目录结构
 */
export async function wikiInit(projectId: number, ref?: ProjectSourceRef): Promise<void> {
    await api.wikiInit({ projectId, ...sourceBodyFields(ref) });
}

/**
 * 获取 Wiki 列表结构
 */
export async function wikiList(projectId: number, ref?: ProjectSourceRef): Promise<WikiListData> {
    return await api.wikiList({ projectId, ...sourceBodyFields(ref) });
}

/**
 * 读取 Wiki 页面内容
 */
export async function wikiRead(projectId: number, pagePath: string): Promise<{ content: string; pagePath: string }> {
    return await api.wikiRead({ projectId, pagePath });
}

/**
 * 移除文件相关的 Wiki 内容
 */
export async function wikiRemove(
    projectId: number,
    filePaths: string[],
    provider?: string,
    model?: string,
): Promise<{ removed: string[]; updated: string[] }> {
    return await api.wikiRemove({ projectId, filePaths, provider, model });
}

/**
 * 执行 Lint 检查
 */
export async function wikiLint(projectId: number, provider?: string, model?: string, ref?: ProjectSourceRef): Promise<LintReportData | null> {
    return await api.wikiLint({ projectId, provider, model, ...sourceBodyFields(ref) });
}

/**
 * 生成综合分析
 */
export async function wikiSynthesis(
    projectId: number,
    topic: string,
    provider?: string,
    model?: string,
    ref?: ProjectSourceRef,
): Promise<{ created: number; updated: number }> {
    return await api.wikiSynthesis({ projectId, topic, provider, model, ...sourceBodyFields(ref) });
}

/**
 * 导出所有 Wiki 页面
 */
export async function wikiExport(projectId: number): Promise<string> {
    const res = await api.wikiExport({ projectId });
    return res?.content || '';
}

/**
 * 获取整个 Wiki 的知识图谱数据（节点 = 页面，边 = [[link]] 引用）
 */
export async function wikiGraph(projectId: number): Promise<WikiGraphData> {
    return await api.wikiGraph({ projectId });
}

/**
 * 获取已处理的源文件路径列表。
 */
export async function wikiProcessedFiles(projectId: number): Promise<string[]> {
    const res = await api.wikiProcessedFiles({ projectId });
    return res?.files || [];
}

// ═══════════════════════════════════════════════════════════════
//  Ingest — 任务队列方式（立即返回 jobId，前端轮询状态）
//  Job 句柄固定发起时的来源（backend/sourceId），轮询与取消
//  按句柄路由，不随 active scope 漂移。
// ═══════════════════════════════════════════════════════════════

/** 把来源描述展开为请求体可选字段（未提供时不携带）。 */
function sourceBodyFields(ref?: Pick<ProjectSourceRef, 'backend' | 'sourceId'>): { sourceId?: string; backend?: string } {
    if (!ref) return {};
    const fields: { sourceId?: string; backend?: string } = {};
    if (ref.sourceId) fields.sourceId = ref.sourceId;
    if (ref.backend) fields.backend = ref.backend;
    return fields;
}

/** Job 句柄：记住发起 ingest 时的项目身份，用于跨请求的路由与校验。 */
export interface WikiJobHandle {
    jobId: string;
    /** `${backend}:${sourceId ?? ''}:${projectId}`，用于跨项目对比。 */
    projectKey: string;
    backend?: 'local' | 'remote';
    sourceId?: string;
    projectId: number;
    /** 服务端模型校验的提示（如模型未在本地配置、将转发企业服务器执行）。 */
    warning?: string;
}

function makeJobHandle(jobId: string, projectId: number, ref?: ProjectSourceRef): WikiJobHandle {
    const backend = ref?.backend;
    const sourceId = ref?.sourceId;
    return {
        jobId,
        projectKey: `${backend ?? 'local'}:${sourceId ?? ''}:${projectId}`,
        backend,
        sourceId,
        projectId,
    };
}

/** Wiki job 轮询间隔（构建是 LLM 密集型，2s 足够，避免打爆 GET /wiki/job/:id）。 */
export const WIKI_JOB_POLL_MS = 2000;
/** 轮询连续失败（null）多少次后视为 job 已消失（TTL 清理 / 服务重启 / source 断连）。 */
export const WIKI_JOB_MAX_POLL_FAILURES = 5;

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 摄入文件到 Wiki。
 * 返回 job 句柄，前端通过 wikiJobStatus(handle) 轮询进度。
 */
export async function wikiIngest(
    projectId: number,
    filePaths: string[],
    provider?: string,
    model?: string,
    ref?: ProjectSourceRef,
): Promise<WikiJobHandle> {
    const data = await api.wikiIngest({ projectId, filePaths, provider, model, ...sourceBodyFields(ref) });
    if (!data?.jobId) throw new Error('Ingest failed');
    return { ...makeJobHandle(data.jobId, projectId, ref), warning: data.warning };
}

/**
 * 一键摄入所有项目文件到 Wiki。
 * 返回 job 句柄，前端通过 wikiJobStatus(handle) 轮询进度。
 */
export async function wikiIngestAll(
    projectId: number,
    provider?: string,
    model?: string,
    ref?: ProjectSourceRef,
): Promise<WikiJobHandle> {
    const data = await api.wikiIngestAll({ projectId, provider, model, ...sourceBodyFields(ref) });
    if (!data?.jobId) throw new Error('Ingest-all failed');
    return { ...makeJobHandle(data.jobId, projectId, ref), warning: data.warning };
}

/**
 * 查询 job 状态。带句柄时按句柄来源解析 scope，随请求携带（useScope），
 * 不读也不改全局 active scope。返回 null 表示本次查询失败——可能是瞬时
 * 网络问题，也可能是 job 已被清理（TTL / 服务重启 / 权限不匹配）或
 * source 断连。调用方应连续多次失败后再判定 job 消失，不要把单次 null
 * 当作构建完成。
 */
export async function wikiJobStatus(job: WikiJobHandle | string): Promise<JobState | null> {
    const handle = typeof job === 'string' ? null : job;
    const jobId = handle ? handle.jobId : job;
    try {
        const config = handle
            ? { hideErrorAlert: true as const, useScope: resolveScopeForSourceRef(handle) }
            : { hideErrorAlert: true as const };
        const data = await http.get(
            `/api/wiki/job/${encodeURIComponent(jobId)}`,
            config,
        );
        return data || null;
    } catch {
        // resolveScopeForSourceRef 在 source 断连时抛错——同样归入查询失败
        return null;
    }
}

/**
 * 取消正在运行的 ingest job。带句柄时取消请求按句柄来源路由（useScope），
 * 不读也不改全局 active scope。source 断连时抛错，由调用方处理。
 */
export async function wikiCancel(job: WikiJobHandle | string): Promise<void> {
    const handle = typeof job === 'string' ? null : job;
    const jobId = handle ? handle.jobId : job;
    const body = { jobId, ...(handle ? sourceBodyFields(handle) : {}) };
    const config = handle
        ? { hideErrorAlert: true as const, useScope: resolveScopeForSourceRef(handle) }
        : { hideErrorAlert: true as const };
    await api.wikiCancel(body, config);
}

/**
 * 创建 ingest job 并轮询直到终态，逐次回调进度。
 * 供 Agent 工具等无 UI 轮询的场景使用；句柄来源固定为传入的 ref。
 */
export async function wikiIngestWithProgress(
    projectId: number,
    filePaths: string[],
    onProgress: (state: JobState) => void,
    provider?: string,
    model?: string,
    ref?: ProjectSourceRef,
): Promise<JobState> {
    const handle = await wikiIngest(projectId, filePaths, provider, model, ref);
    let consecutiveFailures = 0;
    for (;;) {
        await sleep(WIKI_JOB_POLL_MS);
        const state = await wikiJobStatus(handle);
        if (!state) {
            consecutiveFailures++;
            if (consecutiveFailures >= WIKI_JOB_MAX_POLL_FAILURES) {
                throw new Error('Job status unavailable — the ingest job may have been cleaned up or the source went offline');
            }
            continue;
        }
        consecutiveFailures = 0;
        onProgress(state);
        if (state.status === 'completed' || state.status === 'failed' || state.status === 'cancelled') {
            return state;
        }
    }
}