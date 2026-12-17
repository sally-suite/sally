import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import Loading from 'chat-list/components/loading';
import {
    getSessionsPaginated,
    getSession,
    deleteSession,
    clearAllSessions,
    searchSessions,
} from 'chat-list/service/session';
import { Session } from 'chat-list/service/db';
import imageStore from 'chat-list/utils/image';
import {
    History,
    Search,
    Trash2,
    Eraser,
    MessageSquare,
    Folder,
    AlertCircle,
    XCircle,
    ChevronLeft,
} from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { useSessionRunningIndicator } from 'chat-list/hook/useSessionRunningIndicator';
import { Alert, AlertDescription } from 'chat-list/components/ui/alert';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { Sheet, SheetContent, SheetTrigger } from 'chat-list/components/ui/sheet';
import Tooltip from 'chat-list/components/tooltip';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { debounce } from 'chat-list/utils';
import { IChatPlugin } from 'chat-list/types/plugin';
import Avatar from 'chat-list/components/avatars';

interface ISessionListProps {
    /** Custom trigger element; defaults to the history icon button */
    trigger?: React.ReactNode;
}

/** Group sessions by relative date label */
function getDateLabel(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return 'This Week';
    if (diffDays < 30) return 'This Month';
    return 'Older';
}

function groupSessionsByDate(sessions: Session[]): { label: string; items: Session[] }[] {
    const order = ['Today', 'Yesterday', 'This Week', 'This Month', 'Older'];
    const map = new Map<string, Session[]>();

    for (const s of sessions) {
        const label = getDateLabel(s.createdAt);
        if (!map.has(label)) map.set(label, []);
        map.get(label)!.push(s);
    }

    return order
        .filter((l) => map.has(l))
        .map((label) => ({ label, items: map.get(label)! }));
}

const ITEMS_PER_PAGE = 20;

export default function SessionList({ trigger }: ISessionListProps) {
    const [open, setOpen] = useState(false);
    const { t } = useTranslation('base');
    const plugins = useAgentStore((s) => s.plugins);
    const currentProject = useProjectStore((s) => s.currentProject);
    const setTasks = useProjectStore((s) => s.setTasks);
    const resetList = useSessionStore((s) => s.resetList);
    const setViewMode = useSessionStore((s) => s.setViewMode);
    const restoreTree = chatActions.restoreTree;
    const setPlugin = chatActions.setPlugin;
    const setMode = chatActions.setMode;

    const [sessions, setSessions] = useState<Session[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [page, setPage] = useState(0);
    const [agentMap, setAgentMap] = useState<Record<string, IChatPlugin>>({});
    const [searchValue, setSearchValue] = useState('');
    // 会话「运行中」标记：本地 per-session 实时状态优先，服务端 /statuses
    // 快照兜底（页面刷新后本地 Map 为空）；仅在面板展开时启用。
    const isSessionRunning = useSessionRunningIndicator(undefined, open);

    const { value: tipVisible, setValue: setTipVisible } = useLocalStore(
        'sally-chat-history-tip',
        '1'
    );
    const { showAlert } = useAlert();
    const loaderRef = useRef<HTMLDivElement>(null);
    const observer = useRef<IntersectionObserver | null>(null);

    // ── Build agent lookup map ──────────────────────────────────────────────
    useEffect(() => {
        const map: Record<string, IChatPlugin> = {};
        plugins?.forEach((p) => {
            map[p.action] = p;
        });
        setAgentMap(map);
    }, [plugins]);

    // ── Initial load + project change ──────────────────────────────────────
    const loadSessions = useCallback(async () => {
        setLoading(true);
        setSessions([]);
        setPage(0);
        setHasMore(true);
        console.log('loadSessions');
        try {
            const result = await getSessionsPaginated(0, ITEMS_PER_PAGE, currentProject?.id);
            setSessions(result ?? []);
            if ((result?.length ?? 0) < ITEMS_PER_PAGE) setHasMore(false);
            setPage(1);
        } catch (e) {
            console.error('SessionList: failed to load sessions', e);
        } finally {
            setLoading(false);
        }
    }, [currentProject]);

    useEffect(() => {
        if (open) {
            loadSessions();
        }
    }, [open, loadSessions]);

    // Listen for chat history changes to refresh when data is saved
    useEffect(() => {
        const handleChange = () => {
            if (open) {
                loadSessions();
            }
        };
        window.addEventListener('chat_history_changed', handleChange);
        return () => window.removeEventListener('chat_history_changed', handleChange);
    }, [open, loadSessions]);

    // ── Infinite scroll ────────────────────────────────────────────────────
    const loadMore = useCallback(async () => {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
        try {
            const result = await getSessionsPaginated(
                page * ITEMS_PER_PAGE,
                ITEMS_PER_PAGE,
                currentProject?.id
            );
            if ((result?.length ?? 0) < ITEMS_PER_PAGE) setHasMore(false);
            setSessions((prev) => [...prev, ...(result ?? [])]);
            setPage((p) => p + 1);
        } catch (e) {
            console.error('SessionList: failed to load more sessions', e);
        } finally {
            setLoadingMore(false);
        }
    }, [page, loadingMore, hasMore, currentProject]);

    useEffect(() => {
        if (observer.current) observer.current.disconnect();
        if (!loaderRef.current || !hasMore) return;
        observer.current = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) loadMore();
            },
            { threshold: 0.1 }
        );
        observer.current.observe(loaderRef.current);
        return () => observer.current?.disconnect();
    }, [loadMore, hasMore]);

    // ── Search ─────────────────────────────────────────────────────────────
    const doSearch = useCallback(
        debounce(async (keyword: string) => {
            if (!keyword.trim()) {
                loadSessions();
                return;
            }
            setLoading(true);
            try {
                const result = await searchSessions(keyword, 'input', currentProject?.id);
                setSessions(result ?? []);
                setHasMore(false);
            } catch (e) {
                console.error('SessionList: search failed', e);
            } finally {
                setLoading(false);
            }
        }, 500),
        [currentProject, loadSessions]
    );

    const onSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setSearchValue(val);
        doSearch(val);
    };

    // ── Restore session ────────────────────────────────────────────────────
    const restore = async (session: Session) => {
        const plg = plugins?.find((p) => p.action === session.agent);
        if (plg) {
            plg.conversationId = session.id;
            setPlugin?.(plg);
            setMode?.(plg.action, 'chat');
        }

        // Always fetch the full session detail before restoring — the list row
        // can be a stale snapshot taken while a background agent run was still
        // streaming (in-flight tool cards, truncated replies).
        let full = session;
        try {
            const detail = await getSession(session.id);
            if (detail) full = detail;
        } catch (e) {
            console.error('session-list: failed to load session detail', e);
        }

        imageStore.load(full.images || {});
        setTasks?.(full.tasks ?? []);
        if (full.tree && restoreTree) {
            restoreTree(full.tree, full.messages || [], full.memory || []);
            // setViewMode?.('tree');
        } else {
            if (plg) {
                plg.memory = full.memory || [];
            }
            resetList(full.messages || []);
        }
        setOpen(false);
    };

    // ── Delete session ─────────────────────────────────────────────────────
    const removeSession = async (sessionId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        await deleteSession(sessionId);
        loadSessions();
    };

    // ── Clear all ─────────────────────────────────────────────────────────
    const clearHistory = () => {
        showAlert({
            title: t('common.clear_history'),
            description: t('common.clear_history_tip'),
            confirmText: t('common.confirm'),
            cancelText: t('common.cancel'),
            onConfirm: async () => {
                await clearAllSessions();
                loadSessions();
            },
        });
    };

    // ── Render session card ────────────────────────────────────────────────
    const renderSessionCard = (session: Session) => {
        const firstMessage =
            typeof session.messages[0]?.content === 'string'
                ? session.messages[0].content
                : 'No message content';
        const agent = agentMap[session.agent];

        return (
            <div
                key={session.id}
                onClick={() => restore(session)}
                className="group relative flex flex-col gap-1.5 p-3 rounded-xl border border-transparent dark:border-gray-700/50 bg-gray-50 dark:bg-secondary/50 hover:bg-white dark:hover:bg-accent hover:border-primary/20 hover:shadow-sm transition-all duration-150 cursor-pointer"
            >
                {/* Top row: agent avatar + model */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar
                            icon={agent?.icon}
                            name={agent?.name}
                            height={16}
                            width={16}
                        />
                        <span className="text-xs font-medium text-gray-600 dark:text-muted-foreground truncate">
                            {agent?.name ?? session.agent}
                        </span>
                        {/* Agent 运行中标记：本地实时状态优先，服务端兜底（刷新后） */}
                        {isSessionRunning(session.id) && (
                            <span
                                className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"
                                title={t('common.running', 'Running')}
                            />
                        )}
                    </div>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 shrink-0">{session.model}</span>
                </div>

                {/* Message preview */}
                <p className="text-xs text-gray-700 dark:text-foreground line-clamp-2 leading-relaxed">
                    {firstMessage}
                </p>

                {/* Bottom row: date + delete */}
                <div className="relative flex items-center text-[10px] text-gray-400 dark:text-gray-500">
                    <span>{new Date(session.createdAt).toLocaleDateString()}</span>
                    <button
                        onClick={(e) => removeSession(session.id, e)}
                        className="absolute right-0 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500 transition-all"
                        title={t('common.delete', 'Delete')}
                    >
                        <Trash2 className="h-3 w-3" />
                    </button>
                </div>
            </div>
        );
    };

    const grouped = groupSessionsByDate(sessions);

    const defaultTrigger = (
        <Tooltip tip={t('common.chat_history', 'Chat History')}>
            <div className="w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors">
                <History height={18} width={18} />
            </div>
        </Tooltip>
    );

    // ── Panel content ──────────────────────────────────────────────────────
    const panel = (
        <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-card">
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b dark:border-gray-700 shrink-0">
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setOpen(false)}
                        className="p-1 rounded-md text-gray-400 dark:text-gray-500 hover:text-primary hover:bg-primary/8 transition-colors"
                        title={t('common.close', 'Close')}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-semibold text-gray-800 dark:text-foreground">
                        {t('common.chat_history', 'Chat History')}
                    </span>
                    {currentProject && (
                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/8 text-primary text-[10px] font-medium">
                            <Folder className="h-2.5 w-2.5" />
                            {currentProject.name}
                        </span>
                    )}
                </div>
                <Tooltip tip={t('common.clear_all_history', 'Clear all history')}>
                    <button
                        onClick={clearHistory}
                        className="p-1.5 rounded-md text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                        <Eraser className="h-3.5 w-3.5" />
                    </button>
                </Tooltip>
            </div>

            {/* Search */}
            <div className="px-3 py-2 shrink-0">
                <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 dark:text-gray-500 pointer-events-none" />
                    <Input
                        className="h-8 pl-8 text-xs bg-gray-50 dark:bg-secondary border-gray-200 dark:border-gray-700 focus:bg-white dark:focus:bg-gray-800"
                        placeholder={t('common.search', 'Search conversations…')}
                        value={searchValue}
                        onChange={onSearchChange}
                    />
                </div>
            </div>

            {/* Local-storage tip banner */}
            {tipVisible === '1' && (
                <div className="px-3 pb-1 shrink-0">
                    <Alert className="relative items-start p-2 text-xs bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800">
                        {/* <AlertCircle className="h-3.5 w-3.5 shrink-0 mr-1.5 text-amber-500" /> */}
                        <AlertDescription className="pr-5 text-[10px] leading-tight text-amber-700 dark:text-amber-300">
                            {t('common.history_alert')}
                        </AlertDescription>
                        <button
                            onClick={() => setTipVisible('2')}
                            className="absolute top-1.5 right-1.5 text-amber-400 dark:text-amber-300 hover:text-amber-600 dark:hover:text-amber-200"
                        >
                            <XCircle className="h-3.5 w-3.5" />
                        </button>
                    </Alert>
                </div>
            )}

            {/* Session list */}
            <div className="flex-1 overflow-y-auto px-2 pb-4">
                {loading ? (
                    <Loading className="h-32" />
                ) : sessions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-40 text-gray-400 dark:text-gray-500 gap-2">
                        <MessageSquare className="h-8 w-8 text-gray-200 dark:text-gray-700" />
                        <span className="text-xs dark:text-muted-foreground">{t('common.no_history', 'No conversations yet')}</span>
                        {currentProject && (
                            <span className="text-[10px] text-gray-300 dark:text-gray-600">
                                {t('common.no_history_in_project', 'in')} {currentProject.name}
                            </span>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-col gap-4 pt-1">
                        {grouped.map(({ label, items }) => (
                            <div key={label}>
                                <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider px-1 mb-1.5">
                                    {label}
                                </p>
                                <div className="flex flex-col gap-1.5">
                                    {items.map(renderSessionCard)}
                                </div>
                            </div>
                        ))}
                        <div ref={loaderRef} className="py-2 flex justify-center">
                            {loadingMore && <Loading className="h-5 w-5" />}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );

    // ── Render ─────────────────────────────────────────────────────────────
    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
                {trigger ?? defaultTrigger}
            </SheetTrigger>
            <SheetContent side="right" className="p-0 w-80 sm:w-96 flex flex-col h-full pointer-events-auto">
                {panel}
            </SheetContent>
        </Sheet>
    );
}
