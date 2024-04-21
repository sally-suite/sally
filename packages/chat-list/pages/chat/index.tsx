import React from 'react';
import LeftNavigation from 'chat-list/components/nav-left';
import ChatRender from 'chat-list/components/chat-render'
import { cn } from 'chat-list/lib/utils';
const App = () => {
    return (
        <div className="flex flex-row h-screen w-full">
            <div className='flex-shrink-0 overflow-x-hidden bg-token-sidebar-surface-primary border-r'>
                <LeftNavigation />
            </div>
            <div className="flex-1 flex h-full flex-col overflow-auto">
                <ChatRender className={cn('border-r h-full w-full')} />
            </div>
        </div>
    );
};

export default App;
