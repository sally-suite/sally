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

export interface LintReportData {
    dead_links: Array<{ file: string; broken_link: string; reason: string }>;
    orphan_pages: Array<{ file: string; last_updated: string }>;
    low_confidence: Array<{ file: string; fields: string[]; reason: string }>;
    index_inconsistencies: Array<{ issue: string }>;
    empty_fields: Array<{ file: string; fields: string[] }>;
    summary: string;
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
 * 获取已处理的源文件路径列表。
 * 返回相对于项目根目录的文件路径数组（如 ['/readme.md', '/docs/guide.docx']）。
 */
export async function wikiProcessedFiles(projectId: number): Promise<string[]> {
    const res = await api.wikiProcessedFiles({ projectId });
    return res?.files || [];
}

/**
 * 摄入文件到 Wiki（通过 SSE 流式返回进度）
 *
 * @param projectId - 项目 ID
 * @param filePaths - 文件路径数组
 * @param onProgress - 进度回调
 * @returns Promise，在完成后 resolve
 */
export function wikiIngest(
    projectId: number,
    filePaths: string[],
    onProgress: (event: IngestProgressEvent) => void,
    provider?: string,
    model?: string,
): Promise<void> {
    return sseIngestRequest('/api/wiki/ingest', { projectId, filePaths, provider, model }, onProgress);
}

/**
 * 一键摄入所有项目文件到 Wiki（通过 SSE 流式返回进度）
 */
export function wikiIngestAll(
    projectId: number,
    onProgress: (event: IngestProgressEvent) => void,
    provider?: string,
    model?: string,
): Promise<void> {
    return sseIngestRequest('/api/wiki/ingest-all', { projectId, provider, model }, onProgress);
}

/**
 * SSE ingest 通用请求
 */
function sseIngestRequest(
    endpoint: string,
    body: Record<string, any>,
    onProgress: (event: IngestProgressEvent) => void,
): Promise<void> {
    return new Promise((resolve, reject) => {
        const baseUrl = SHEET_CHAT_SITE || '';
        const url = `${baseUrl}${endpoint}`;

        fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        })
            .then((response) => {
                if (!response.ok) {
                    return response.json().then((err) => {
                        reject(new Error(err.message || 'Ingest failed'));
                    });
                }

                const reader = response.body?.getReader();
                if (!reader) {
                    reject(new Error('No response body'));
                    return;
                }

                const decoder = new TextDecoder();
                let buffer = '';

                const read = () => {
                    reader.read().then(({ done, value }) => {
                        if (done) {
                            resolve();
                            return;
                        }

                        buffer += decoder.decode(value, { stream: true });
                        const lines = buffer.split('\n');
                        buffer = lines.pop() || '';

                        let currentEvent = '';
                        for (const line of lines) {
                            if (line.startsWith('event: ')) {
                                currentEvent = line.slice(7).trim();
                            } else if (line.startsWith('data: ')) {
                                const dataStr = line.slice(6);
                                try {
                                    const data = JSON.parse(dataStr);
                                    if (currentEvent === 'error') {
                                        reject(new Error(data.message || 'Ingest error'));
                                        return;
                                    }
                                    if (currentEvent === 'finish') {
                                        resolve();
                                        return;
                                    }
                                    onProgress({ phase: currentEvent as IngestProgressEvent['phase'], ...data });
                                } catch {
                                    // 忽略解析错误
                                }
                            }
                        }

                        read();
                    }).catch(reject);
                };

                read();
            })
            .catch(reject);
    });
}
