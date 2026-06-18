import React, { useEffect, useState } from 'react';
import LeftNavigation from 'chat-list/components/nav-left';
import ChatRender from 'chat-list/components/chat-render';
import { cn } from 'chat-list/lib/utils';
import { Menu } from 'lucide-react';
import PreviewRender from 'chat-list/components/render-preview';

const App = () => {
    const [open, setOpen] = useState(false);
    const [sidebarWidth, setSidebarWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-sidebar-width');
            return saved ? parseInt(saved, 10) : 260;
        }
        return 260;
    });
    const [isDesktop, setIsDesktop] = useState(false);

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

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);

    return (
        <div className="flex flex-row h-screen w-full pl-0 transition-[padding] duration-150" style={{ paddingLeft: isDesktop ? `${sidebarWidth}px` : '0px' }}>
            <div className={cn(
                'fixed top-0 left-0 right-0 bottom-0 z-10 bg-gray-600 transition-all ',
                open ? ' opacity-50' : 'opacity-0',
                open ? '' : ' pointer-events-none'
            )}
                onClick={() => setOpen(false)}></div>

            <div className={cn(
                'fixed top-0 bottom-0 left-0 z-20 transition-all duration-300 sm:transition-none sm:translate-x-0',
                'flex-shrink-0 overflow-x-hidden bg-white border-r border-gray-200',
                open ? 'translate-x-0' : '-translate-x-full'
            )}
                style={{ width: isDesktop ? `${sidebarWidth}px` : '260px' }}
            >
                <LeftNavigation onOpen={(open) => setOpen(open)} />
                {isDesktop && (
                    <div
                        onMouseDown={handleMouseDown}
                        className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30"
                    />
                )}
            </div>
            <div className="flex-1 flex h-full flex-row justify-center overflow-auto relative">
                <div className='w-full fixed left-0 top-0 right-0 sm:hidden bg-white border-b p-3 z-10 flex items-center gap-2'>
                    <Menu onClick={() => setOpen(!open)} className="cursor-pointer text-gray-600" />
                    <span className="font-semibold text-sm">Sally Chat</span>
                </div>
                <ChatRender className={cn(
                    'h-full flex-1 max-w-[700px] pt-12 sm:pt-0'
                )} />
                <PreviewRender />
            </div>
        </div>
    );
};

export default App;
