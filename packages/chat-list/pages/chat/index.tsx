import React, { useEffect, useState, useRef, useCallback } from 'react';
import LeftNavigation from 'chat-list/components/nav-left';
import ChatRender from 'chat-list/components/chat-render';
import { cn } from 'chat-list/lib/utils';
import { Menu, PanelLeftOpen } from 'lucide-react';
import PreviewRender from 'chat-list/components/render-preview';
import ProjectFilesSidebar from 'chat-list/components/project-files-panel/sidebar';

const App = () => {
    const [open, setOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-sidebar-collapsed');
            return saved === 'true';
        }
        return false;
    });
    const [sidebarWidth, setSidebarWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-sidebar-width');
            return saved ? parseInt(saved, 10) : 260;
        }
        return 260;
    });
    const [isDesktop, setIsDesktop] = useState(false);
    const [filePanelOpen, setFilePanelOpen] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-file-panel-open');
            return saved === 'true';
        }
        return true; // default open
    });

    const saveFilePanelState = useCallback((open: boolean) => {
        localStorage.setItem('sally-file-panel-open', String(open));
    }, []);

    const prevProjectIdRef = useRef<number | null>(null);

    useEffect(() => {
        const checkDesktop = () => {
            setIsDesktop(window.innerWidth >= 640);
        };
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const handleMouseDown = (e: React.MouseEvent) => {
        e.preventDefault();
        const startX = e.clientX;
        const startWidth = sidebarWidth;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const newWidth = Math.max(200, Math.min(450, startWidth + (moveEvent.clientX - startX)));
            setSidebarWidth(newWidth);
            localStorage.setItem('sally-sidebar-width', String(newWidth));
        };

        const handleMouseUp = () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    // Track current project id for saving file panel state
    const currentProjectIdRef = useRef<number | null>(null);

    // Listen to project_changed event to toggle file panel
    const handleProjectChanged = useCallback((e: Event) => {
        const detail = (e as CustomEvent).detail;
        const newId = detail?.id;

        if (prevProjectIdRef.current === newId) {
            // Same project clicked → toggle
            setFilePanelOpen(prev => {
                const next = !prev;
                saveFilePanelState(next);
                return next;
            });
        }
        // Different project → keep current state, no change

        prevProjectIdRef.current = newId;
        currentProjectIdRef.current = newId;
    }, [saveFilePanelState]);

    useEffect(() => {
        window.addEventListener('project_changed', handleProjectChanged);
        return () => window.removeEventListener('project_changed', handleProjectChanged);
    }, [handleProjectChanged]);

    const handleToggleFilePanel = useCallback(() => {
        setFilePanelOpen(prev => {
            const next = !prev;
            saveFilePanelState(next);
            return next;
        });
    }, [saveFilePanelState]);

    useEffect(() => {
        window.addEventListener('toggle_file_panel', handleToggleFilePanel);
        return () => window.removeEventListener('toggle_file_panel', handleToggleFilePanel);
    }, [handleToggleFilePanel]);

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);

    const handleToggleCollapse = useCallback(() => {
        setSidebarCollapsed(prev => {
            const next = !prev;
            localStorage.setItem('sally-sidebar-collapsed', String(next));
            return next;
        });
    }, []);

    return (
        <div className="flex flex-row h-screen w-full pl-0 transition-[padding] duration-150" style={{ paddingLeft: isDesktop && !sidebarCollapsed ? `${sidebarWidth}px` : '0px' }}>
            <div className={cn(
                'fixed top-0 left-0 right-0 bottom-0 z-10 bg-gray-600 dark:bg-slate-900/80 transition-all ',
                open ? ' opacity-50' : 'opacity-0',
                open ? '' : ' pointer-events-none'
            )}
                onClick={() => setOpen(false)}></div>

            <div className={cn(
                'fixed top-0 bottom-0 left-0 z-20 transition-all duration-300 sm:transition-none sm:translate-x-0',
                'flex-shrink-0 overflow-x-hidden bg-white dark:bg-black border-r border-gray-200 dark:border-slate-800',
                open ? 'translate-x-0' : '-translate-x-full',
                isDesktop && sidebarCollapsed ? 'sm:-translate-x-full' : ''
            )}
                style={{ width: isDesktop ? `${sidebarWidth}px` : '260px', }}
            >
                <LeftNavigation onOpen={(open) => setOpen(open)} onToggleCollapse={handleToggleCollapse} filePanelOpen={filePanelOpen} />
                {isDesktop && (
                    <div
                        onMouseDown={handleMouseDown}
                        className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30"
                    />
                )}
            </div>

            {/* Project Files Sidebar - between left nav and chat */}
            {isDesktop && (
                <ProjectFilesSidebar
                    open={filePanelOpen}
                    onClose={() => {
                        setFilePanelOpen(false);
                        saveFilePanelState(false);
                    }}
                />
            )}

            <div className="flex-1 flex h-full flex-row justify-center overflow-auto relative dark:bg-black">
                {/* Drag region for frameless window - pointer-events: none allows clicks through to underlying elements */}
                <div
                    className="absolute top-0 left-0 right-0 z-50 pointer-events-none"
                    style={{ height: '32px', WebkitAppRegion: 'drag' } as React.CSSProperties}
                />
                {/* Expand button when sidebar is collapsed on desktop */}
                {isDesktop && sidebarCollapsed && (
                    <div className="fixed left-0 top-10 z-[60]">
                        <button
                            onClick={handleToggleCollapse}
                            className="p-1.5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-r-md shadow-sm hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-500 dark:text-slate-400 hover:text-primary transition-colors"
                            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                            title="Expand sidebar"
                        >
                            <PanelLeftOpen size={16} />
                        </button>
                    </div>
                )}
                <div className='w-full fixed left-0 top-0 right-0 sm:hidden bg-white dark:bg-black border-b dark:border-slate-800 p-3 z-10 flex items-center gap-2'>
                    <Menu onClick={() => setOpen(!open)} className="cursor-pointer text-gray-600 dark:text-slate-400" />
                    <span className="font-semibold text-sm dark:text-slate-100">Sally Chat</span>
                </div>
                <ChatRender className={cn(
                    'h-full flex-1 pt-8 overflow-hidden'
                )} />
                <PreviewRender />
            </div>
        </div>
    );
};

export default App;