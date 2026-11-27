/**
 * wiki-tab.tsx — Wiki Tab 主组件
 *
 * 管理 Wiki 的视图状态：
 * - guide: 未初始化引导页
 * - index: 目录页（entities/concepts/synthesis）
 * - page: 页面阅读
 * - lint: 质量检查报告
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, AlertTriangle, Wrench, Trash2, ChevronDown, ChevronRight, BookOpen, Play, Zap, FilePlus } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import useChatState from 'chat-list/hook/useChatState';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { show } from 'chat-list/components/ui/use-toast';
import {
    wikiList,
    wikiIngest,
    wikiIngestAll,
    wikiInit,
    wikiLint,
    wikiCancel,
    wikiJobStatus,
    wikiProcessedFiles,
    WikiJobHandle,
    WikiListData,
    LintReportData,
    WIKI_JOB_POLL_MS,
    WIKI_JOB_MAX_POLL_FAILURES,
} from 'chat-list/service/wiki';
import { buildProjectSourceRef } from 'chat-list/service/backend-scope';
import { getProjectFileService } from 'chat-list/service/file';
import { getProjectWikiEnable, setProjectWikiEnable } from 'chat-list/local/local';
import WikiGuide from './wiki-guide';
import WikiIndexView from './wiki-index-view';
import WikiFilePicker from './wiki-file-picker';

type ViewState = 'loading' | 'guide' | 'index' | 'page' | 'lint';

/** localStorage key: background job handles keyed by handle.projectKey. */
const WIKI_JOB_STORE_KEY = 'wiki_job_handles';

function loadStoredJobs(): Record<string, WikiJobHandle> {
    try {
        const raw = localStorage.getItem(WIKI_JOB_STORE_KEY);
        return raw ? (JSON.parse(raw) as Record<string, WikiJobHandle>) : {};
    } catch {
        return {};
    }
}

function persistStoredJobs(map: Map<string, WikiJobHandle>): void {
    try {
        localStorage.setItem(WIKI_JOB_STORE_KEY, JSON.stringify(Object.fromEntries(map)));
    } catch {
        // 存储不可用不阻断主流程，仅失去跨刷新恢复能力
    }
}

interface IWikiTabProps {
    onPreviewFile?: (path: string) => void;
    onWikiFilesChanged?: () => void;
    /** 已勾选的页面路径（相对 wiki/ 目录），用于"添加到聊天" */
    selectedPages?: Set<string>;
    /** 勾选/取消勾选某个页面 */
    onToggleSelectPage?: (pagePath: string) => void;
}

export default function WikiTab(props: IWikiTabProps) {
    const { onPreviewFile, onWikiFilesChanged, selectedPages, onToggleSelectPage } = props;
    const { currentProject, model, provider } = useChatState();
    const { t } = useTranslation(['wiki','base']);

    const [viewState, setViewState] = useState<ViewState>('loading');
    const [wikiData, setWikiData] = useState<WikiListData | null>(null);
    const [currentPage, setCurrentPage] = useState<string>('');
    const [building, setBuilding] = useState(false);
    const [progressMessage, setProgressMessage] = useState('');
    const [lintReport, setLintReport] = useState<LintReportData | null>(null);
    const { showAlert } = useAlert();
    const [linting, setLinting] = useState(false);
    const [lintError, setLintError] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [wikiCancelling, setWikiCancelling] = useState(false);

    const projectId = currentProject?.id ?? 0;
    // Multi-source: project ids repeat across enterprise sources — same-id
    // switches between sources must refetch wiki data / re-key local prefs.
    const projectKey: number | string = currentProject?.sourceId
        ? `${currentProject.sourceId}:${projectId}`
        : projectId;

    // ─── Wiki 开关（自治，存 localStorage）──────────────────────
    const [wikiEnabled, setWikiEnabled] = useState(false);

    useEffect(() => {
        if (projectId != null) {
            setWikiEnabled(getProjectWikiEnable(projectKey) === true);
        } else {
            setWikiEnabled(false);
        }
    }, [projectId, projectKey]);

    const handleToggleWiki = useCallback((enabled: boolean) => {
        setWikiEnabled(enabled);
        if (projectId != null) {
            setProjectWikiEnable(projectKey, enabled);
        }
    }, [projectId, projectKey]);

    // ─── 文件选择弹窗（添加文件到 Wiki）────────────────────────
    const [pickerOpen, setPickerOpen] = useState(false);
    const [indexedFiles, setIndexedFiles] = useState<Set<string>>(new Set());
    const [ingesting, setIngesting] = useState(false);

    // 打开弹窗前加载已索引文件（用于 "Indexed" 标记）
    const openFilePicker = useCallback(async () => {
        try {
            const files = await wikiProcessedFiles(projectId);
            setIndexedFiles(new Set(files));
        } catch {
            setIndexedFiles(new Set());
        }
        setPickerOpen(true);
    }, [projectId]);

    const wikiJobRef = useRef<WikiJobHandle | null>(null);
    const wikiPollTimerRef = useRef<number | null>(null);
    const wikiPollInFlightRef = useRef(false);

    // ─── 后台 job 句柄（按 handle.projectKey 记忆）────────────────
    // 切走项目时暂停轮询但不取消，任务在服务端继续执行；切回项目时
    // 恢复轮询查看状态。持久化到 localStorage，页面刷新后也能恢复
    // （服务端 job 仍在内存时）。
    const backgroundJobsRef = useRef<Map<string, WikiJobHandle> | null>(null);

    /** 惰性初始化的后台 job 存储访问器（集中 null 处理，避免散落的非空断言）。 */
    function jobStore(): Map<string, WikiJobHandle> {
        if (!backgroundJobsRef.current) {
            backgroundJobsRef.current = new Map(Object.entries(loadStoredJobs()));
        }
        return backgroundJobsRef.current;
    }

    const registerBackgroundJob = useCallback((job: WikiJobHandle) => {
        const map = jobStore();
        map.set(job.projectKey, job);
        persistStoredJobs(map);
    }, []);

    const removeBackgroundJob = useCallback((job: WikiJobHandle) => {
        const map = jobStore();
        const stored = map.get(job.projectKey);
        // 仅当存储的仍是这个句柄时移除，避免误删同项目的新任务
        if (stored?.jobId === job.jobId) {
            map.delete(job.projectKey);
            persistStoredJobs(map);
        }
    }, []);

    // 找到当前项目的后台任务（按 projectId + sourceId 匹配，避免键格式漂移）
    const findBackgroundJob = useCallback((): WikiJobHandle | null => {
        for (const job of jobStore().values()) {
            if (job.projectId === projectId && (job.sourceId ?? '') === (currentProject?.sourceId ?? '')) {
                return job;
            }
        }
        return null;
    }, [projectId, currentProject]);

    // 加载 Wiki 列表
    const loadWikiList = useCallback(async () => {
        if (!projectId && projectId !== 0) return;
        try {
            const data = await wikiList(projectId);
            setWikiData(data);
            if (!data.initialized || data.stats.totalPages === 0) {
                setViewState('guide');
            } else {
                setViewState('index');
            }
        } catch {
            setViewState('guide');
        }
    }, [projectId, projectKey]);

    useEffect(() => {
        loadWikiList();
    }, [loadWikiList]);

    // 打开页面 — 仅触发外部 FilePreview，不显示内部预览
    const handleSelectPage = useCallback(async (pagePath: string) => {
        setCurrentPage(pagePath);
        // 通过路径触发外部文件预览，Wiki 文件存储在项目 wiki/ 目录下
        onPreviewFile?.(`wiki/${pagePath}`);
    }, [onPreviewFile]);

    // 打开知识图谱 — 虚拟预览文件，由 FilePreview 特判渲染为图谱
    const handleOpenGraph = useCallback(() => {
        onPreviewFile?.('__graph__/knowledge-graph.wikigraph');
    }, [onPreviewFile]);

    const stopPolling = useCallback(() => {
        if (wikiPollTimerRef.current !== null) {
            window.clearInterval(wikiPollTimerRef.current);
            wikiPollTimerRef.current = null;
        }
    }, []);

    const startPolling = useCallback((job: WikiJobHandle) => {
        stopPolling();
        wikiJobRef.current = job;

        // 连续查询失败（job 消失 / source 断连 / 网络抖动）计数——
        // 单次 null 不能当作构建完成处理，避免假完成刷新。
        let pollFailures = 0;

        wikiPollTimerRef.current = window.setInterval(async () => {
            if (wikiPollInFlightRef.current) return;
            wikiPollInFlightRef.current = true;
            let state: Awaited<ReturnType<typeof wikiJobStatus>>;
            try {
                state = await wikiJobStatus(job);
            } finally {
                wikiPollInFlightRef.current = false;
            }
            if (!state) {
                pollFailures++;
                if (pollFailures < WIKI_JOB_MAX_POLL_FAILURES) {
                    // 瞬时失败：继续轮询
                    return;
                }
                console.warn(`[wiki] Job ${job.jobId} unavailable after ${pollFailures} polls — stop polling (job may be cleaned up or source offline)`);
                stopPolling();
                setBuilding(false);
                setWikiCancelling(false);
                wikiJobRef.current = null;
                removeBackgroundJob(job);
                // job 已无法查询：刷新列表看实际数据，但不触发 onWikiFilesChanged
                loadWikiList();
                return;
            }
            pollFailures = 0;
            setProgressMessage(state.progress);
            switch (state.status) {
                case 'completed':
                    stopPolling();
                    setBuilding(false);
                    setWikiCancelling(false);
                    wikiJobRef.current = null;
                    removeBackgroundJob(job);
                    loadWikiList();
                    onWikiFilesChanged?.();
                    break;
                case 'failed':
                    stopPolling();
                    setBuilding(false);
                    setWikiCancelling(false);
                    wikiJobRef.current = null;
                    removeBackgroundJob(job);
                    break;
                case 'cancelled':
                    stopPolling();
                    setBuilding(false);
                    setWikiCancelling(false);
                    wikiJobRef.current = null;
                    removeBackgroundJob(job);
                    setProgressMessage('');
                    break;
            }
        }, WIKI_JOB_POLL_MS);
    }, [stopPolling, loadWikiList, onWikiFilesChanged, removeBackgroundJob]);

    // 取消当前构建
    const handleCancelBuild = useCallback(async () => {
        const job = wikiJobRef.current;
        if (job) {
            setWikiCancelling(true);
            try {
                await wikiCancel(job);
            } catch {
                // ignore
            }
        }
    }, []);

    // Cleanup on unmount：仅停止轮询，不取消任务。
    // 任务在服务端继续执行，句柄已持久化（backgroundJobsRef /
    // localStorage），重新进入面板或刷新页面后可恢复状态查看。
    useEffect(() => {
        return () => {
            stopPolling();
            wikiJobRef.current = null;
        };
    }, [stopPolling]);

    // ─── 项目切换 / 首次进入：暂停无关轮询，恢复当前项目的后台任务 ──
    // 切走的项目不取消（任务继续执行、继续消耗模型额度），切回时恢复。
    const prevProjectKeyRef = useRef<number | string | null>(null);
    useEffect(() => {
        const firstRun = prevProjectKeyRef.current === null;
        if (!firstRun && prevProjectKeyRef.current === projectKey) return;
        prevProjectKeyRef.current = projectKey;

        // 暂停任何正在进行的轮询（句柄已在 backgroundJobsRef 中，可恢复）
        stopPolling();
        wikiJobRef.current = null;
        setWikiCancelling(false);

        // 恢复当前项目的后台任务（含首次进入 / 页面刷新后的恢复）
        const resumed = findBackgroundJob();
        if (resumed) {
            setBuilding(true);
            setProgressMessage(t('tab_resuming', 'Resuming background build...'));
            startPolling(resumed);
        } else if (!firstRun) {
            setBuilding(false);
            setProgressMessage('');
        }
    }, [projectKey, stopPolling, startPolling, findBackgroundJob, t]);

    // ─── 将弹窗中选中的文件加入 Wiki ────────────────────────────
    const handleIngest = useCallback(async (paths: string[]) => {
        if (paths.length === 0) return;

        // 使用 wiki 即视为开启
        handleToggleWiki(true);

        const sourceRef = buildProjectSourceRef(currentProject);

        try {
            await wikiInit(projectId, sourceRef);
        } catch {
            // 可能已初始化
        }

        setIngesting(true);
        setBuilding(true);
        setWikiCancelling(false);
        setProgressMessage(t('tab_preparing'));

        try {
            const job = await wikiIngest(projectId, paths, provider, model, sourceRef);
            registerBackgroundJob(job);
            startPolling(job);
            // 服务端模型校验提示：模型不在本地配置、将转发企业服务器执行等
            if (job.warning) {
                show(job.warning);
            }
        } catch (error: any) {
            setBuilding(false);
            setProgressMessage(t('tab_build_failed', { message: error.message }));
        } finally {
            setIngesting(false);
        }
    }, [projectId, currentProject, provider, model, startPolling, registerBackgroundJob, t, handleToggleWiki]);

    // 一键构建全部文件
    const handleStartBuildAll = useCallback(async () => {
        const sourceRef = buildProjectSourceRef(currentProject);

        try {
            await wikiInit(projectId, sourceRef);
        } catch {
            // 可能已初始化
        }

        setBuilding(true);
        setWikiCancelling(false);
        setProgressMessage(t('tab_build_all'));

        try {
            const job = await wikiIngestAll(projectId, provider, model, sourceRef);
            registerBackgroundJob(job);
            startPolling(job);
            if (job.warning) {
                show(job.warning);
            }
        } catch (error: any) {
            setBuilding(false);
            setProgressMessage(t('tab_build_failed', { message: error.message }));
        }
    }, [projectId, currentProject, provider, model, startPolling, registerBackgroundJob, t]);

    // Lint 检查
    const handleRunLint = useCallback(async () => {
        setLinting(true);
        setLintError('');
        try {
            const report = await wikiLint(projectId, provider, model, buildProjectSourceRef(currentProject));
            setLintReport(report);
            setViewState('lint');
        } catch (error: any) {
            setLintError(error.message || t('lint_check_failed'));
        } finally {
            setLinting(false);
        }
    }, [projectId, currentProject, provider, model, t]);

    // 删除整个 Wiki 目录
    const handleDeleteWiki = useCallback(() => {
        showAlert({
            title: t('tab_delete_title'),
            description: t('tab_delete_confirm'),
            confirmText: t('tab_delete_confirm_text'),
            cancelText: t('tab_delete_cancel_text'),
            onConfirm: async () => {
                setDeleting(true);
                try {
                    const service = getProjectFileService();
                    if (service) {
                        await service.rmdir('wiki', true);
                    }
                    // 重置状态到引导页
                    setViewState('guide');
                    setWikiData(null);
                    onWikiFilesChanged?.();
                } catch (error: any) {
                    console.error('Delete wiki failed:', error);
                } finally {
                    setDeleting(false);
                }
            },
        });
    }, [onWikiFilesChanged, showAlert, t]);

    // 从 Lint 返回目录
    const handleBackFromLint = useCallback(() => {
        setViewState('index');
        setLintReport(null);
    }, []);

    // Wiki 文件选择弹窗（各分支共用）
    const filePicker = (
        <WikiFilePicker
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            onConfirm={handleIngest}
            indexedFiles={indexedFiles}
            submitting={ingesting}
        />
    );

    // 加载中
    if (viewState === 'loading') {
        return (
            <>
                {filePicker}
                <div className="flex items-center justify-center flex-1 dark:bg-card">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400 dark:text-muted-foreground" />
                </div>
            </>
        );
    }

    // Lint 报告页
    if (viewState === 'lint') {
        return (
            <>
                {filePicker}
                <div className="flex flex-col flex-1 overflow-hidden dark:bg-card">
                <div className="flex items-center gap-2 px-3 py-2 border-b dark:border-border shrink-0">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleBackFromLint}
                        className="h-8"
                    >
                        {t('lint_back')}
                    </Button>
                    <span className="text-xs font-semibold text-gray-600 dark:text-muted-foreground">{t('lint_title')}</span>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                    {lintReport ? (
                        <>
                            <div className="text-xs text-gray-600 dark:text-muted-foreground p-2 bg-gray-50 dark:bg-card rounded">
                                {lintReport.summary}
                            </div>

                            {lintReport.dead_links.length > 0 && (
                                <LintSection icon={<AlertTriangle className="h-3.5 w-3.5 text-red-500" />} title={t('lint_dead_links', { count: lintReport.dead_links.length })}>
                                    {lintReport.dead_links.map((item, i) => (
                                        <div key={i} className="text-[11px] py-1 border-b border-gray-100 dark:border-border last:border-0">
                                            <span className="font-medium text-gray-700 dark:text-foreground">{item.file}</span>
                                            <span className="text-gray-400"> → </span>
                                            <span className="text-red-600 dark:text-red-400">{item.broken_link}</span>
                                            <span className="text-gray-400 ml-1">({item.reason})</span>
                                        </div>
                                    ))}
                                </LintSection>
                            )}

                            {lintReport.orphan_pages.length > 0 && (
                                <LintSection icon={<Wrench className="h-3.5 w-3.5 text-amber-500" />} title={t('lint_orphan_pages', { count: lintReport.orphan_pages.length })}>
                                    {lintReport.orphan_pages.map((item, i) => (
                                        <div key={i} className="text-[11px] py-1 border-b border-gray-100 dark:border-border last:border-0">
                                            <span className="font-medium text-gray-700 dark:text-foreground">{item.file}</span>
                                            <span className="text-gray-400 ml-2">{t('lint_last_updated')} {item.last_updated}</span>
                                        </div>
                                    ))}
                                </LintSection>
                            )}

                            {lintReport.low_confidence.length > 0 && (
                                <LintSection icon={<AlertTriangle className="h-3.5 w-3.5 text-yellow-500" />} title={t('lint_low_confidence', { count: lintReport.low_confidence.length })}>
                                    {lintReport.low_confidence.map((item, i) => (
                                        <div key={i} className="text-[11px] py-1 border-b border-gray-100 dark:border-border last:border-0">
                                            <span className="font-medium text-gray-700 dark:text-foreground">{item.file}</span>
                                            <span className="text-gray-400 ml-1">{t('lint_reason')} {item.fields.join(', ')}</span>
                                            <div className="text-yellow-600 dark:text-yellow-400">{item.reason}</div>
                                        </div>
                                    ))}
                                </LintSection>
                            )}

                            {lintReport.index_inconsistencies.length > 0 && (
                                <LintSection icon={<Wrench className="h-3.5 w-3.5 text-orange-500" />} title={t('lint_index_inconsistencies', { count: lintReport.index_inconsistencies.length })}>
                                    {lintReport.index_inconsistencies.map((item, i) => (
                                        <div key={i} className="text-[11px] py-1 text-gray-600 dark:text-muted-foreground">{item.issue}</div>
                                    ))}
                                </LintSection>
                            )}

                            {lintReport.empty_fields.length > 0 && (
                                <LintSection icon={<Wrench className="h-3.5 w-3.5 text-gray-500" />} title={t('lint_empty_fields', { count: lintReport.empty_fields.length })}>
                                    {lintReport.empty_fields.map((item, i) => (
                                        <div key={i} className="text-[11px] py-1 border-b border-gray-100 dark:border-border last:border-0">
                                            <span className="font-medium text-gray-700 dark:text-foreground">{item.file}</span>
                                            <span className="text-gray-400 ml-1">{t('lint_reason')} {item.fields.join(', ')}</span>
                                        </div>
                                    ))}
                                </LintSection>
                            )}

                            {lintReport.dead_links.length === 0 &&
                                lintReport.orphan_pages.length === 0 &&
                                lintReport.low_confidence.length === 0 &&
                                lintReport.index_inconsistencies.length === 0 &&
                                lintReport.empty_fields.length === 0 && (
                                    <div className="text-center py-6">
                                        <div className="text-green-500 text-lg mb-1">✓</div>
                                        <div className="text-xs text-gray-500 dark:text-muted-foreground">{t('lint_no_issues')}</div>
                                    </div>
                                )}
                        </>
                    ) : (
                        <div className="text-xs text-gray-500 dark:text-muted-foreground text-center py-6">
                            {lintError || t('lint_no_data')}
                        </div>
                    )}
                </div>
            </div>
            </>
        );
    }

    // Wiki 未启用 — 显示引导开启页面
    if (wikiEnabled === false) {
        return (
            <>
                {filePicker}
                <div className="flex flex-col items-center justify-center flex-1 text-center px-6 py-8 dark:bg-card">
                <div className="h-14 w-14 rounded-full bg-gray-100 dark:bg-card flex items-center justify-center mb-3">
                    <BookOpen className="h-7 w-7 text-gray-400 dark:text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold text-gray-700 dark:text-foreground mb-2">
                    {t('tab_enable_title')}
                </h3>
                <p className="text-sm text-gray-500 dark:text-muted-foreground max-w-[280px] mb-6">
                    {t('tab_enable_desc')}
                </p>
                {/* <p className="text-xs text-gray-400 dark:text-muted-foreground max-w-[260px] mb-6">
                    {t('tab_enable_hint')}
                </p> */}

                <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleToggleWiki(true)}
                    className="h-8"
                >
                    <Play className="h-4 w-4" />
                    {t('tab_enable_button')}
                </Button>
            </div>
            </>
        );
    }

    // 引导页（未初始化）
    if (viewState === 'guide') {
        return (
            <>
                {filePicker}
                <WikiGuide
                    onAddFiles={openFilePicker}
                    onStartBuildAll={handleStartBuildAll}
                    building={building}
                    progressMessage={progressMessage}
                    onCancelBuild={handleCancelBuild}
                    wikiCancelling={wikiCancelling}
                />
            </>
        );
    }

    // 目录页
    if (wikiData) {
        return (
            <>
                {filePicker}
                <div className="flex flex-col flex-1 overflow-hidden dark:bg-card">
                {/* Delete Wiki button at top - ghost variant with Trash2 icon */}
                {/* {wikiData.stats.totalPages > 0 && (
                    <div className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 border-b dark:border-border">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleDeleteWiki}
                            disabled={deleting}
                            className="gap-1.5 h-8 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                            title={t('tab_delete_wiki')}
                        >
                            <Trash2 className="h-4 w-4" />
                            {deleting ? t('tab_deleting') : t('tab_delete_wiki')}
                        </Button>
                    </div>
                )} */}

                <WikiIndexView
                    data={wikiData}
                    onSelectPage={handleSelectPage}
                    currentPage={currentPage}
                    onOpenGraph={handleOpenGraph}
                    selectedPages={selectedPages}
                    onToggleSelectPage={onToggleSelectPage}
                />

                {/* Bottom toolbar */}
                {/* <div className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 border-t dark:border-border">
                    {wikiData.stats.totalPages > 0 && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleRunLint}
                            disabled={linting}
                            className="gap-1.5 h-8"
                        >
                            <Wrench className="h-4 w-4" />
                            {linting ? t('lint_checking') : t('lint_quality_check')}
                        </Button>
                    )}
                    {selectedFiles.length > 0 && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleRemoveFromWiki}
                            disabled={removing}
                            className="h-8 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                        >
                            {removing ? t('tab_removing') : t('tab_remove', { count: selectedFiles.length })}
                        </Button>
                    )}
                    <div className="flex-1" />
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleStartBuildAll}
                        disabled={building}
                        className="gap-1.5 h-8"
                    >
                        <Zap className="h-4 w-4" />
                        {t('tab_build_all')}
                    </Button>
                    {selectedFiles.length > 0 && !building && (
                        <Button
                            variant="default"
                            size="sm"
                            onClick={handleStartBuild}
                            className="h-8"
                        >
                            <Play className="h-4 w-4" />
                            {(t as any)('tab_add_files')} ({selectedFiles.length})
                        </Button>
                    )}
                </div> */}
                <div className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 border-t dark:border-border">
                    <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 h-8"
                        onClick={openFilePicker}
                        disabled={building}
                    >
                        <FilePlus className="h-4 w-4" />
                        {t('tab_add_files', 'Add Files')}
                    </Button>
                    <div className="flex-1" />
                    <Button
                        variant="destructive"
                        size="sm"
                        disabled={building}
                        className="gap-1.5 h-8"
                        onClick={handleDeleteWiki}
                    >
                        <Trash2 className="h-4 w-4" />
                          {t('base:common.remove')}
                    </Button>
                </div>

                {building && (
                    <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border">
                        <div className="flex items-center gap-2 text-xs text-primary">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            {progressMessage}
                        </div>
                    </div>
                )}
            </div>
            </>
        );
    }

    return filePicker;
}

// ─── LintSection: collapsible sub-component ────────────────────

function LintSection({
    icon,
    title,
    children,
}: {
    icon: React.ReactNode;
    title: string;
    children: React.ReactNode;
}) {
    const [expanded, setExpanded] = useState(true);
    return (
        <div className="bg-gray-50 dark:bg-card rounded overflow-hidden">
            <Button
                variant="ghost"
                onClick={() => setExpanded(!expanded)}
                className="flex items-center gap-2 w-full px-2.5 py-2 text-left justify-start rounded-none"
            >
                {expanded ? (
                    <ChevronDown className="h-3 w-3 text-gray-400 shrink-0" />
                ) : (
                    <ChevronRight className="h-3 w-3 text-gray-400 shrink-0" />
                )}
                {icon}
                <span className="text-xs font-medium text-gray-600 dark:text-muted-foreground">
                    {title}
                </span>
            </Button>
            {expanded && <div className="px-2.5 pb-2">{children}</div>}
        </div>
    );
}