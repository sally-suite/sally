/* eslint-disable @typescript-eslint/no-unused-vars */

import React, { useContext, useEffect } from 'react';

import { UserProvider, UserContext } from 'chat-list/store/userContext';
import { SiteConfigProvider } from 'chat-list/store/siteConfig';
import { ChatProvider } from 'chat-list/store/chatContext';
import { RouterProvider } from 'react-router-dom';
import { DocType, IChatPlugin } from 'chat-list/types/plugin';
import { Toaster } from "chat-list/components/ui/toaster";
// import AgentStore from 'chat-list/pages/agent-store';
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import { AlertProvider } from 'chat-list/components/ui/use-alert';
import { useTranslation } from 'react-i18next';
import { ThemeProvider } from "chat-list/components/theme-provider"
import Loading from 'chat-list/components/loading';
import { initHardwareBack } from 'chat-list/native-bridge';
// Resolves to login-panel/index.enter.tsx in the enterprise build.
import LoginPanel from 'chat-list/components/login-panel';

interface IMainProps {
    docType: DocType;
    plugins: IChatPlugin[];
    router: any;
}

/**
 * Enterprise auth gate, placed between UserProvider and ChatProvider:
 *
 * - bootstrapping auth (token / license restore) → full-screen splash
 * - not authenticated → full-screen login page (LoginPanel); the main page
 *   is not rendered at all, since plugins / conversations are user-scoped
 *   and meaningless unauthenticated
 * - authenticated → render the app subtree; ChatProvider then handles its
 *   own agents/overrides bootstrap gate before showing children
 *
 * Because ChatProvider is only mounted in authenticated state, login /
 * re-login remounts it and all agent bootstrap runs cleanly from scratch.
 */
function AppGate({ children }: { children: React.ReactNode }) {
    const { user, loading } = useContext(UserContext);
    if (loading) {
        return <Loading />;
    }
    if (!user.isAuthenticated) {
        // Full-screen login page: the login form shows directly,
        // on success `isAuthenticated` flips and the app renders.
        return <LoginPanel />;
    }
    return <>{children}</>;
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
        // Capacitor App plugin consumes back; without a listener the native shell does not exit.
        initHardwareBack();
    }, []);
    return (
        <React.StrictMode>
            <SiteConfigProvider>
                <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
                    <TooltipProvider>
                        <AlertProvider>
                            <UserProvider>
                                <AppGate>
                                    <ChatProvider key={i18n.resolvedLanguage} docType={docType} plugins={plugins}>
                                        <RouterProvider router={router} />
                                        <Toaster />
                                    </ChatProvider>
                                </AppGate>
                            </UserProvider>
                        </AlertProvider>
                    </TooltipProvider>
                </ThemeProvider>
            </SiteConfigProvider>
        </React.StrictMode>
    );
}
