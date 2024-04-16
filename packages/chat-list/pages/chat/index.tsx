import React from 'react';
import LeftNavigation from 'chat-list/components/nav-left';

import ChatRender from 'chat-list/components/chat-render'
import useChatState from 'chat-list/hook/useChatState';
import Header from 'chat-list/components/header';
const App = () => {
    const { plugin } = useChatState();
    return (
        <div className="flex flex-row h-screen">
            {/* Left Navigation */}
            <div className='flex-shrink-0 overflow-x-hidden bg-token-sidebar-surface-primary'>
                <LeftNavigation />
            </div>
            <div className="flex-1 flex flex-col h-full">
                <div className='w-full'>
                    <Header className=' justify-center ' title={plugin.name} />
                </div>
                <div className='flex-1 flex flex-row  h-full items-stretch'>
                    <ChatRender className='flex-1 shrink-0 border-r' mode='chat-list' />
                    {
                        plugin.render && (
                            <ChatRender className='flex-1 shrink-0' mode="tool" />
                        )
                    }
                </div>

            </div>
        </div>
    );
};

export default App;
