/* eslint-disable @typescript-eslint/no-unused-vars */

import React, { useEffect } from 'react';

import { UserProvider } from 'chat-list/store/userContext';
import { ChatProvider } from 'chat-list/store/chatContext';
import { RouterProvider } from 'react-router-dom';
import { DocType, IChatPlugin } from 'chat-list/types/plugin';
import { Toaster } from "chat-list/components/ui/toaster";
// import AgentStore from 'chat-list/pages/agent-store';
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import { AlertProvider } from 'chat-list/components/ui/use-alert';
import { useTranslation } from 'react-i18next';
import { ThemeProvider } from "chat-list/components/theme-provider";
import DeskScopeBridge from 'chat-list/components/desk-scope-bridge/index';

interface IMainProps {
    docType: DocType;
    plugins: IChatPlugin[];
    router: any;
}

export default function Main({ router, docType, plugins }: IMainProps) {
    const { t, i18n } = useTranslation('base', {
        lng: 'en-US',
    });

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);
    return (
        <React.StrictMode>
            <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
                <TooltipProvider>
                    <AlertProvider>
                        <UserProvider>
                            <ChatProvider key={i18n.resolvedLanguage} docType={docType} plugins={plugins}>
                                <DeskScopeBridge />
                                <RouterProvider router={router} />
                                <Toaster />
                            </ChatProvider>
                        </UserProvider>
                    </AlertProvider>
                </TooltipProvider>
            </ThemeProvider>
        </React.StrictMode>
    );
}
