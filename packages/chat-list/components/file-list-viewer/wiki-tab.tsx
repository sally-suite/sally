/** Wiki tab: guide, index, page, lint views. */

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
    }
}

interface IWikiTabProps {
    onPreviewFile?: (path: string) => void;
    onWikiFilesChanged?: () => void;
    /** Selected wiki page paths for add-to-chat */
    selectedPages?: Set<string>;
    /** Toggle page selection */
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

    const [pickerOpen, setPickerOpen] = useState(false);
    const [indexedFiles, setIndexedFiles] = useState<Set<string>>(new Set());
    const [ingesting, setIngesting] = useState(false);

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

    const backgroundJobsRef = useRef<Map<string, WikiJobHandle> | null>(null);

    /** Lazy wiki job store accessor (null-safe). */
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
        if (stored?.jobId === job.jobId) {
            map.delete(job.projectKey);
            persistStoredJobs(map);
        }
    }, []);

    const findBackgroundJob = useCallback((): WikiJobHandle | null => {
        for (const job of jobStore().values()) {
            if (job.projectId === projectId && (job.sourceId ?? '') === (currentProject?.sourceId ?? '')) {
                return job;
            }
        }
        return null;
    }, [projectId, currentProject]);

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

    const handleSelectPage = useCallback(async (pagePath: string) => {
        setCurrentPage(pagePath);
        onPreviewFile?.(`wiki/${pagePath}`);
    }, [onPreviewFile]);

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
                    return;
                }
                console.warn(`[wiki] Job ${job.jobId} unavailable after ${pollFailures} polls — stop polling (job may be cleaned up or source offline)`);
                stopPolling();
                setBuilding(false);
                setWikiCancelling(false);
                wikiJobRef.current = null;
                removeBackgroundJob(job);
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

    useEffect(() => {
        return () => {
            stopPolling();
            wikiJobRef.current = null;
        };
    }, [stopPolling]);

    const prevProjectKeyRef = useRef<number | string | null>(null);
    useEffect(() => {
        const firstRun = prevProjectKeyRef.current === null;
        if (!firstRun && prevProjectKeyRef.current === projectKey) return;
        prevProjectKeyRef.current = projectKey;

        stopPolling();
        wikiJobRef.current = null;
        setWikiCancelling(false);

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

    const handleIngest = useCallback(async (paths: string[]) => {
        if (paths.length === 0) return;

        handleToggleWiki(true);

        const sourceRef = buildProjectSourceRef(currentProject);

        try {
            await wikiInit(projectId, sourceRef);
        } catch {
        }

        setIngesting(true);
        setBuilding(true);
        setWikiCancelling(false);
        setProgressMessage(t('tab_preparing'));

        try {
            const job = await wikiIngest(projectId, paths, provider, model, sourceRef);
            registerBackgroundJob(job);
            startPolling(job);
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

    const handleStartBuildAll = useCallback(async () => {
        const sourceRef = buildProjectSourceRef(currentProject);

        try {
            await wikiInit(projectId, sourceRef);
        } catch {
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

    const handleBackFromLint = useCallback(() => {
        setViewState('index');
        setLintReport(null);
    }, []);

    const filePicker = (
        <WikiFilePicker
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            onConfirm={handleIngest}
            indexedFiles={indexedFiles}
            submitting={ingesting}
        />
    );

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