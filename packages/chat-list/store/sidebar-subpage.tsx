import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDocumentSession } from 'chat-list/utils/document-session';

/**
 * In-sidebar subpages for the enterprise document workspace. In the browser
 * workspace the OnlyOffice editor and the chat sidebar share one route, so
 * top-level router navigation (e.g. /prompt-manage) would replace the whole
 * page and unmount the editor. While a document session is active, management
 * pages are rendered as an overlay inside the sidebar instead. Other ends
 * (Office add-in etc.) have no document session here and keep using the
 * top-level routes.
 */
export type SidebarSubpage = 'prompt-manage' | 'skill-manage' | 'skill-store';

const SUBPAGE_BY_PATH: Record<string, SidebarSubpage> = {
    '/prompt-manage': 'prompt-manage',
    '/skill-manage': 'skill-manage',
    '/skill-store': 'skill-store',
};

interface SidebarSubpageValue {
    subpage: SidebarSubpage | null;
    openSubpage: (page: SidebarSubpage) => void;
    closeSubpage: () => void;
}

const SidebarSubpageContext = createContext<SidebarSubpageValue | null>(null);

/** Direct access to the sidebar subpage state (null outside the provider). */
export function useSidebarSubpage(): SidebarSubpageValue | null {
    return useContext(SidebarSubpageContext);
}

/**
 * Broadcast when the installed skill set changes (store install/uninstall,
 * skill-manage add/delete/edit). Welcome-page cards listen for this and
 * reload, which covers the in-sidebar overlay flow where the cards stay
 * mounted while the management page is open on top of them.
 */
export const SKILLS_CHANGED_EVENT = 'sally:skills-changed';

export function notifySkillsChanged(): void {
    try {
        window.dispatchEvent(new CustomEvent(SKILLS_CHANGED_EVENT));
    } catch {
        // non-browser env → ignore
    }
}

export function SidebarSubpageProvider({ children }: { children: React.ReactNode }) {
    const [subpage, setSubpage] = useState<SidebarSubpage | null>(null);
    const value = useMemo<SidebarSubpageValue>(() => ({
        subpage,
        openSubpage: (page) => setSubpage(page),
        closeSubpage: () => setSubpage(null),
    }), [subpage]);
    return (
        <SidebarSubpageContext.Provider value={value}>
            {children}
        </SidebarSubpageContext.Provider>
    );
}

/**
 * Navigation helper for welcome-page cards: inside the document workspace the
 * management pages open as a sidebar subpage (editor stays mounted); anywhere
 * else it falls back to the regular router navigation.
 */
export function useSidebarNavigation() {
    const ctx = useContext(SidebarSubpageContext);
    const navigate = useNavigate();
    return useCallback((path: string) => {
        const page = SUBPAGE_BY_PATH[path];
        if (ctx && page && getDocumentSession()) {
            ctx.openSubpage(page);
            return;
        }
        navigate(path);
    }, [ctx, navigate]);
}
