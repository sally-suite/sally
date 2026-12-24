/**
 * service/wiki.ts — Wiki client service.
 *
 * Wraps Wiki API calls for UI components.
 */

import api from '@api/index';
import http from 'chat-list/utils/request';
import { ProjectSourceRef, resolveScopeForSourceRef } from 'chat-list/service/backend-scope';

// ─── Types ────────────────────────────────────────────────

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
//  API methods
// ═══════════════════════════════════════════════════════════════

/**
 * Initialize the Wiki directory layout
 */
export async function wikiInit(projectId: number, ref?: ProjectSourceRef): Promise<void> {
    await api.wikiInit({ projectId, ...sourceBodyFields(ref) });
}

/**
 * Fetch Wiki list structure
 */
export async function wikiList(projectId: number, ref?: ProjectSourceRef): Promise<WikiListData> {
    return await api.wikiList({ projectId, ...sourceBodyFields(ref) });
}

/**
 * Read a Wiki page
 */
export async function wikiRead(projectId: number, pagePath: string): Promise<{ content: string; pagePath: string }> {
    return await api.wikiRead({ projectId, pagePath });
}

/**
 * Remove Wiki content linked to files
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
 * Run Wiki lint
 */
export async function wikiLint(projectId: number, provider?: string, model?: string, ref?: ProjectSourceRef): Promise<LintReportData | null> {
    return await api.wikiLint({ projectId, provider, model, ...sourceBodyFields(ref) });
}

/**
 * Generate synthesis pages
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
 * Export all Wiki pages
 */
export async function wikiExport(projectId: number): Promise<string> {
    const res = await api.wikiExport({ projectId });
    return res?.content || '';
}

/**
 * Wiki knowledge graph (nodes = pages, edges = [[link]] references)
 */
export async function wikiGraph(projectId: number): Promise<WikiGraphData> {
    return await api.wikiGraph({ projectId });
}

/**
 * List source file paths already ingested.
 */
export async function wikiProcessedFiles(projectId: number): Promise<string[]> {
    const res = await api.wikiProcessedFiles({ projectId });
    return res?.files || [];
}

// ═══════════════════════════════════════════════════════════════
//  Ingest — job queue (returns jobId immediately; UI polls status).
//  Job handles pin backend/sourceId at creation; poll/cancel route by handle,
//  not the mutable active scope.
// ═══════════════════════════════════════════════════════════════

/** Expand project source ref into optional request body fields. */
function sourceBodyFields(ref?: Pick<ProjectSourceRef, 'backend' | 'sourceId'>): { sourceId?: string; backend?: string } {
    if (!ref) return {};
    const fields: { sourceId?: string; backend?: string } = {};
    if (ref.sourceId) fields.sourceId = ref.sourceId;
    if (ref.backend) fields.backend = ref.backend;
    return fields;
}

/** Job handle: project identity at ingest start for routing and validation. */
export interface WikiJobHandle {
    jobId: string;
    /** `${backend}:${sourceId ?? ''}:${projectId}` for cross-project comparison. */
    projectKey: string;
    backend?: 'local' | 'remote';
    sourceId?: string;
    projectId: number;
    /** Server model validation hint (e.g. model missing locally, will run on enterprise). */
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

/** Wiki job poll interval (LLM-heavy builds; 2s avoids hammering GET /wiki/job/:id). */
export const WIKI_JOB_POLL_MS = 2000;
/** Consecutive null poll failures before treating the job as gone (TTL / restart / disconnect). */
export const WIKI_JOB_MAX_POLL_FAILURES = 5;

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Ingest files into Wiki. Returns a job handle; poll via wikiJobStatus(handle).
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
 * Ingest all project files. Returns a job handle; poll via wikiJobStatus(handle).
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
 * Query job status. With a handle, resolves scope from the handle (useScope) without
 * touching global active scope. null = this poll failed (transient network, TTL cleanup,
 * restart, permission mismatch, or source offline). Treat as gone only after repeated
 * failures — do not treat a single null as completion.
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
        // resolveScopeForSourceRef throws when source is offline — count as poll failure
        return null;
    }
}

/**
 * Cancel a running ingest job. With a handle, routes cancel via useScope from the handle.
 * Throws when source is offline; caller handles errors.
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
 * Create an ingest job and poll until terminal state, calling onProgress each tick.
 * For agent tools without a UI poller; handle source is the passed ref.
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