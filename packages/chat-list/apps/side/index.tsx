import React, { useState } from 'react';

import { createRoot } from 'react-dom/client';
import { plugins } from 'chat-list/plugins/side';
import { init } from 'chat-list/service/log'
import { UserProvider } from 'chat-list/store/userContext';
import { ChatProvider } from 'chat-list/store/chatContext';
import { createMemoryRouter, createHashRouter, RouterProvider } from 'react-router-dom';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';

import { DocType, IChatPlugin } from 'chat-list/types/plugin';
import { getLocalStore } from 'chat-list/local/local';
import { Toaster } from "chat-list/components/ui/toaster";
import CreateAgent from 'chat-list/pages/create-agent';
import Chat from 'chat-list/pages/side/index.sidepanel'
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import 'chat-list/locales/i18n';
import { useTranslation } from 'react-i18next';
import Bookmarks from 'chat-list/components/bookmarks';
import PromptManage from 'chat-list/pages/prompt-manage';

const router = createMemoryRouter(
    [
        {
            path: '/',
            element: <Chat />
        },
        {
            path: '/create-agent',
            element: <CreateAgent />,
        },
        {
            path: '/setting/:id',
            element: <CreateAgent />,
        },
        {
            path: '/prompt-manage',
            element: <PromptManage />
        },
        {
            path: '/:agent/*',
            element: <Chat />
        },
        {
            path: '/bookmarks/:agent',
            element: <Bookmarks />
        },

        // {
        //   path: '/agent-store',
        //   element: <AgentStore />,
        // }
    ],
    {
        basename: '/',
    }
);

interface IMainProps {
    docType: DocType;
    plugins: IChatPlugin[];
}

export default function Main({ docType, plugins }: IMainProps) {
    const [wellcome, setWellcome] = useState(getLocalStore('sheet-chat-wellcome'));
    const { t, i18n } = useTranslation('base', {
        lng: 'en-US',
    });

    // useEffect(() => {
    //   const loading = document.getElementById('loading');
    //   if (loading) {
    //     loading.remove();
    //   }
    // }, []);
    return (
        <React.StrictMode>
            <TooltipProvider>
                <UserProvider>
                    <ChatProvider docType={docType} plugins={plugins}>
                        <RouterProvider router={router} />
                        <Toaster />
                    </ChatProvider>
                </UserProvider>
            </TooltipProvider>
        </React.StrictMode>
    );
}

export const render = () => {

    init();
    let container: any = document.getElementById('__sally_chat__');
    if (!container) {
        container = document.createElement('div');
        container.id = '__sally_chat__';
        document.body.appendChild(container);
    }

    const root = createRoot(container); // createRoot(container!) if you use TypeScript
    root.render(<Main docType='side' plugins={plugins} />);
};

