import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import LeftNavigation from 'chat-list/components/nav-left';
import { ProjectUrlSync } from 'chat-list/hook/useProjectUrlSync';
import { cn } from 'chat-list/lib/utils';
import { Menu, PanelLeftOpen } from 'lucide-react';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import { WorkspaceContentFrame } from 'chat-list/components/workspace-content-frame';
import { ProjectSourcePluginsProvider } from 'chat-list/project-sources/project-source-plugins-context';
import { BrowserNavigateHost } from 'chat-list/project-sources/plugins/browser/browser-navigate-host';
import { hasDeskBrowserIpc } from 'chat-list/utils/desk-embedded-browser';
import { DeskBrowserUiSync } from 'chat-list/components/agent-browser/desk-browser-ui-sync.desk';

interface ChatLayoutProps {
    /** When rendered outside a route, pass the page content directly. */
    children?: React.ReactNode;
}

/**
 * ChatLayout — the persistent shell for all chat-app pages.
 *
 * It owns the left navigation column (collapse state, mobile drawer) and
 * renders the routed page in the remaining workspace. When used as a route
 * layout it renders <Outlet />; when used standalone it renders `children`.
 *
 * Every nav-left menu item is a route; this component only manages the
 * chrome, so adding a new page is "add a route + a page component" — no
 * panel-boolean plumbing required.
 */
export default function ChatLayout({ children }: ChatLayoutProps) {
    const content = children ?? <Outlet />;
    const [open, setOpen] = useState(false);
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
        return (
            <ProjectSourcePluginsProvider>
            {hasDeskBrowserIpc() ? <BrowserNavigateHost /> : null}
        {hasDeskBrowserIpc() ? <DeskBrowserUiSync /> : null}
            <div className="flex flex-col h-screen w-full">
                <ProjectUrlSync />
                <div className="w-full flex-shrink-0 bg-white dark:bg-background border-b dark:border-border p-3 flex items-center gap-2 sm:hidden">
                    <Menu onClick={() => setOpen(!open)} className="cursor-pointer text-gray-600 dark:text-muted-foreground" />
                    <span className="font-semibold text-sm dark:text-foreground">Sally</span>
                </div>
                <div className="flex flex-row flex-1 min-h-0 overflow-hidden relative">
                    <div
                        className={cn(
                            'fixed top-0 left-0 right-0 bottom-0 z-10 bg-gray-600 dark:bg-card/80 transition-all',
                            open ? 'opacity-50' : 'opacity-0 pointer-events-none'
                        )}
                        onClick={() => setOpen(false)}
                    />
                    <div className={cn(
                        'fixed top-0 bottom-0 left-0 z-20 w-[260px] flex-shrink-0 overflow-x-hidden bg-gray-100/90 dark:bg-background transition-transform duration-300',
                        open ? 'translate-x-0' : '-translate-x-full'
                    )}>
                        {navContent}
                    </div>
                    <div className="flex-1 flex min-h-0 min-w-0 flex-row overflow-hidden bg-gray-100/90 dark:bg-background">
                        <WorkspaceContentFrame className="flex-1 min-w-0">
                            {content}
                        </WorkspaceContentFrame>
                    </div>
                </div>
            </div>
            </ProjectSourcePluginsProvider>
        );
    }

    return (
        <ProjectSourcePluginsProvider>
        {hasDeskBrowserIpc() ? <BrowserNavigateHost /> : null}
        {hasDeskBrowserIpc() ? <DeskBrowserUiSync /> : null}
        <div className="h-screen w-full bg-gray-100/90 dark:bg-background">
            {/* Keeps the chat project context in sync with the URL. Mounted here
                so every consumer of ChatLayout (chat routes, note/references
                compat pages) gets the sync exactly once. */}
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
