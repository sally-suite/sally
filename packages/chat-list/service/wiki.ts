/**
 * service/wiki.ts — Wiki 前端服务
 *
 * 封装所有 Wiki 相关的 API 调用，供 UI 组件使用。
 */

import api from '@api/index';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';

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
export async function wikiInit(projectId: number): Promise<void> {
    await api.wikiInit({ projectId });
}

/**
 * 获取 Wiki 列表结构
 */
export async function wikiList(projectId: number): Promise<WikiListData> {
    return await api.wikiList({ projectId });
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
export async function wikiLint(projectId: number, provider?: string, model?: string): Promise<LintReportData | null> {
    return await api.wikiLint({ projectId, provider, model });
}

/**
 * 生成综合分析
 */
export async function wikiSynthesis(
    projectId: number,
    topic: string,
    provider?: string,
    model?: string,
): Promise<{ created: number; updated: number }> {
    return await api.wikiSynthesis({ projectId, topic, provider, model });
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
// ═══════════════════════════════════════════════════════════════

/**
 * 摄入文件到 Wiki。
 * 立即返回 jobId，前端通过 wikiJobStatus(jobId) 轮询进度。
 */
export async function wikiIngest(
    projectId: number,
    filePaths: string[],
    provider?: string,
    model?: string,
): Promise<string> {
    const baseUrl = SHEET_CHAT_SITE || '';
    const res = await fetch(`${baseUrl}/api/wiki/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, filePaths, provider, model }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Ingest failed');
    }
    const data = await res.json();
    return data.data.jobId;
}

/**
 * 一键摄入所有项目文件到 Wiki。
 * 立即返回 jobId，前端通过 wikiJobStatus(jobId) 轮询进度。
 */
export async function wikiIngestAll(
    projectId: number,
    provider?: string,
    model?: string,
): Promise<string> {
    const baseUrl = SHEET_CHAT_SITE || '';
    const res = await fetch(`${baseUrl}/api/wiki/ingest-all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, provider, model }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Ingest-all failed');
    }
    const data = await res.json();
    return data.data.jobId;
}

/**
 * 查询 job 状态。
 * 返回 null 表示 job 已被清理（如已被 remove）。
 */
export async function wikiJobStatus(jobId: string): Promise<JobState | null> {
    const baseUrl = SHEET_CHAT_SITE || '';
    const res = await fetch(`${baseUrl}/api/wiki/job/${encodeURIComponent(jobId)}`);
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || null;
}

/**
 * 取消正在运行的 ingest job
 */
export async function wikiCancel(jobId: string): Promise<void> {
    const baseUrl = SHEET_CHAT_SITE || '';
    await fetch(`${baseUrl}/api/wiki/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId }),
    });
}