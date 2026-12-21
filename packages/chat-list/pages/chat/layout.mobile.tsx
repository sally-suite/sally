import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import LeftNavigation from 'chat-list/components/nav-left';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { ProjectUrlSync } from 'chat-list/hook/useProjectUrlSync';
import { cn } from 'chat-list/lib/utils';
import { Menu, PanelLeftOpen, History, MessageSquarePlus } from 'lucide-react';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import { WorkspaceContentFrame } from 'chat-list/components/workspace-content-frame';
import SessionHistoryList from 'chat-list/components/session-history-list';
import { useNewChatSession } from 'chat-list/hook/useNewChatSession';
import { useBackClose } from 'chat-list/hook/useBackClose';
import { useTranslation } from 'react-i18next';
import { ProjectSourcePluginsProvider } from 'chat-list/project-sources/project-source-plugins-context';

interface ChatLayoutProps {
    children?: React.ReactNode;
}

export default function ChatLayout({ children }: ChatLayoutProps) {
    const content = children ?? <Outlet />;
    const location = useLocation();
    // /skills and /mcp are pushed as full-screen pages on mobile (they render
    // their own header + back button), so the Sally top bar is not mounted.
    // /p/:ref/* variants redirect to the top-level paths, but match anyway.
    const isFullscreenPage = /^\/(p\/[^/]+\/)?(skills|mcp)(\/|$)/.test(location.pathname);
    // 分支切换转场：进入全屏页（技能/连接器）自右滑入（push），返回普通页自左滑入（pop）。
    // class 一经设置就保留在当前分支的内容容器上：分支切换时容器重新挂载/类名新增会重放
    // 动画，分支内导航（如 /skills ↔ /mcp、聊天内跳转）类名不变则不重放。
    // 方向通过渲染期比较 + ref 缓存计算，StrictMode 双渲染与后续重渲染结果一致。
    const prevFullscreenRef = useRef(isFullscreenPage);
    const transitionRef = useRef<'push' | 'pop' | null>(null);
    if (prevFullscreenRef.current !== isFullscreenPage) {
        transitionRef.current = isFullscreenPage ? 'push' : 'pop';
        prevFullscreenRef.current = isFullscreenPage;
    }
    const pageTransition = transitionRef.current;
    const { t } = useTranslation('base');
    const messages = useSessionStore((s) => s.messages);
    // Show "new chat" only when the current session has messages
    const hasMessages = (messages?.length ?? 0) > 0;
    const [open, setOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    // 移动端返回键/手势：先关抽屉/历史面板，而不是退出应用
    useBackClose(open, () => setOpen(false));
    useBackClose(historyOpen, () => setHistoryOpen(false));
    const handleNewChat = useNewChatSession();
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('sally-sidebar-collapsed') === 'true';
        }
        return false;
    });
    const [isDesktop, setIsDesktop] = useState(false);
    const navPanelRef = useRef<ImperativePanelHandle>(null);
    const restoredLayoutRef = useRef(false);
    const [isResizing, setIsResizing] = useState(false);

    useEffect(() => {
        const checkDesktop = () => setIsDesktop(window.innerWidth >= 640);
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const handleToggleCollapse = useCallback(() => {
        const panel = navPanelRef.current;
        if (!panel) return;
        if (panel.isCollapsed()) panel.expand();
        else panel.collapse();
    }, []);

    const handleNavCollapse = useCallback(() => {
        setSidebarCollapsed(true);
        localStorage.setItem('sally-sidebar-collapsed', 'true');
    }, []);

    const handleNavExpand = useCallback(() => {
        setSidebarCollapsed(false);
        localStorage.setItem('sally-sidebar-collapsed', 'false');
    }, []);

    useEffect(() => {
        if (!isDesktop || restoredLayoutRef.current) return;
        restoredLayoutRef.current = true;
        if (sidebarCollapsed) navPanelRef.current?.collapse();
    }, [isDesktop, sidebarCollapsed]);

    const navContent = (
        <LeftNavigation onOpen={setOpen} onToggleCollapse={handleToggleCollapse} />
    );

    if (!isDesktop) {
        // Full-screen pages (skills/mcp): no Sally top bar, no drawers — the
        // page itself renders the header and its back button.
        if (isFullscreenPage) {
            return (
                <ProjectSourcePluginsProvider>
                    <div className="flex h-screen w-full flex-col overflow-hidden bg-white dark:bg-card">
                        <ProjectUrlSync />
                        <div
                            className={cn(
                                'flex min-h-0 flex-1 flex-row overflow-hidden',
                                pageTransition === 'push' && 'mc-page-push',
                            )}
                        >
                            {content}
                        </div>
                    </div>
                </ProjectSourcePluginsProvider>
            );
        }
        return (
            <ProjectSourcePluginsProvider>
            <div className="flex flex-col h-screen w-full">
                <ProjectUrlSync />
                <div className="w-full flex-shrink-0 bg-white dark:bg-background border-b dark:border-border px-3 py-2 flex items-center gap-2 sm:hidden">
                    <button
                        type="button"
                        className="p-1 shrink-0"
                        onClick={() => setOpen(!open)}
                        aria-label={t('common.menu', 'Menu')}
                    >
                        <Menu className="text-gray-600 dark:text-muted-foreground" size={22} />
                    </button>
                    <span className="font-semibold text-sm dark:text-foreground truncate flex-1 min-w-0">
                        Sally
                    </span>
                    <button
                        type="button"
                        className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-muted-foreground hover:bg-gray-100 dark:hover:bg-accent shrink-0"
                        onClick={() => setHistoryOpen(true)}
                        aria-label={t('common.chat_history', 'Chat History')}
                    >
                        <History size={18} />
                        <span className="hidden min-[360px]:inline">{t('common.chat_history', 'History')}</span>
                    </button>
                    {hasMessages && (
                        <button
                            type="button"
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-primary hover:bg-primary/10 shrink-0"
                            onClick={handleNewChat}
                            aria-label={t('common.new_chat', 'New Chat')}
                        >
                            <MessageSquarePlus size={18} />
                            <span className="hidden min-[360px]:inline">{t('common.new_chat', 'New')}</span>
                        </button>
                    )}
                </div>
                <div className="flex flex-row flex-1 min-h-0 overflow-hidden relative">
                    <div
                        className={cn(
                            'fixed top-0 left-0 right-0 bottom-0 z-10 bg-gray-600 dark:bg-card/80 transition-all',
                            open || historyOpen ? 'opacity-50' : 'opacity-0 pointer-events-none',
                        )}
                        onClick={() => {
                            setOpen(false);
                            setHistoryOpen(false);
                        }}
                    />
                    <div
                        className={cn(
                            'fixed top-0 bottom-0 left-0 z-20 w-[min(300px,85vw)] flex-shrink-0 overflow-x-hidden bg-gray-100/90 dark:bg-background transition-transform duration-300',
                            open ? 'translate-x-0' : '-translate-x-full',
                        )}
                    >
                        <LeftNavigation onOpen={setOpen} drawer />
                    </div>
                    <div
                        className={cn(
                            'fixed top-0 bottom-0 right-0 z-20 w-[min(320px,85vw)] flex-shrink-0 overflow-hidden bg-gray-100/95 dark:bg-background border-l dark:border-border shadow-xl transition-transform duration-300',
                            historyOpen ? 'translate-x-0' : 'translate-x-full',
                        )}
                    >
                        <SessionHistoryList
                            showHeader
                            onClose={() => setHistoryOpen(false)}
                            className="h-full"
                        />
                    </div>
                    {/* Mobile: full-bleed content without WorkspaceContentFrame card */}
                    <div
                        className={cn(
                            'flex-1 flex min-h-0 min-w-0 flex-row overflow-hidden bg-white dark:bg-card',
                            pageTransition === 'pop' && 'mc-page-pop',
                        )}
                    >
                        {content}
                    </div>
                </div>
            </div>
            </ProjectSourcePluginsProvider>
        );
    }

    return (
        <ProjectSourcePluginsProvider>
        <div className="h-screen w-full bg-gray-100/90 dark:bg-background">
            <ProjectUrlSync />
            <PanelGroup direction="horizontal" autoSaveId="sally-main-layout" className="h-full w-full">
                <Panel
                    ref={navPanelRef}
                    id="nav"
                    order={1}
                    defaultSize={18}
                    minSize={12}
                    maxSize={30}
                    collapsible
                    collapsedSize={0}
                    onCollapse={handleNavCollapse}
                    onExpand={handleNavExpand}
                    className="min-w-0 bg-gray-100/90 dark:bg-background"
                >
                    {navContent}
                </Panel>
                <PanelResizeHandleGrip onDragging={setIsResizing} />
                <Panel id="workspace" order={2} minSize={30} className="min-w-0">
                    <WorkspaceContentFrame>{content}</WorkspaceContentFrame>
                </Panel>
            </PanelGroup>

            {sidebarCollapsed && (
                <div className="fixed left-0 top-10 z-[60]">
                    <button
                        onClick={handleToggleCollapse}
                        className="p-1.5 bg-white dark:bg-card border border-gray-200 dark:border-border rounded-r-md shadow-sm hover:bg-gray-50 dark:hover:bg-accent text-gray-500 dark:text-muted-foreground hover:text-primary transition-colors"
                        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                        title="Expand sidebar"
                    >
                        <PanelLeftOpen size={16} />
                    </button>
                </div>
            )}

            <ColResizeDragShield active={isResizing} />
        </div>
        </ProjectSourcePluginsProvider>
    );
}