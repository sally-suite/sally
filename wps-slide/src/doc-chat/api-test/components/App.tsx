/* eslint-disable @typescript-eslint/no-unused-vars */

import React, { useEffect } from 'react';

import { UserProvider } from 'chat-list/store/userContext';
// import AgentStore from 'chat-list/pages/agent-store';
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import { AlertProvider } from 'chat-list/components/ui/use-alert';


export default function App({ children }: { children: React.ReactNode }) {

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);
    return (
        <React.StrictMode>
            <TooltipProvider>
                <AlertProvider>
                    <UserProvider>
                        {children}
                    </UserProvider>
                </AlertProvider>
            </TooltipProvider>
        </React.StrictMode>
    );
}
