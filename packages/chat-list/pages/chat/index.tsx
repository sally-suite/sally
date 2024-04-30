import React, { useState } from 'react';
import LeftNavigation from 'chat-list/components/nav-left';
import ChatRender from 'chat-list/components/chat-render'
import { cn } from 'chat-list/lib/utils';
import { Menu } from 'lucide-react'

// import { Tabs, TabsContent, TabsList, TabsTrigger } from "chat-list/components/ui/tabs"
const App = () => {
    const [open, setOpen] = useState(false)
    return (
        <div className="flex flex-row h-screen w-full">

            <div className={cn(
                'fixed top-0 left-0 right-0 bottom-0 z-10 bg-gray-600 transition-all ',
                open ? ' opacity-50' : 'opacity-0',
                open ? '' : ' pointer-events-none'
            )}
                onClick={() => setOpen(false)}></div>

            <div className={cn(
                'fixed top-0 bottom-0 left-0 w-3/4 z-20 sm:relative  sm:top-auto sm:left-auto sm:bottom-auto sm:w-64',
                'flex-shrink-0 overflow-x-hidden bg-token-sidebar-surface-primary border-r  bg-white',
                'transition-all ease-in-out ',
                open ? 'translate-x-0' : '-translate-x-full sm:translate-x-0'
            )}>
                <LeftNavigation onOpen={(open) => setOpen(open)} />
            </div>
            <div className="flex-1 flex h-full flex-col overflow-auto">
                <div className='w-full fixed left-0 top-0 right-0 sm:hidden'>
                    <Menu onClick={() => setOpen(!open)} />
                </div>
                <ChatRender className={cn('border-r h-full flex-1 w-full')} />
            </div>
        </div>
    );
};

export default App;
