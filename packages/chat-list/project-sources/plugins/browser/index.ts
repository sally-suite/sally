import { Globe } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import BrowserLibraryPanel from './browser-library-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'browser',
        version: 1,
        labelKey: 'desk.agent_browser_source',
        icon: Globe,
        category: 'integration',
        allowMultiple: true,
        deletable: true,
    },
    isAvailableInCatalog: ({ build, project }) => {
        if (build !== 'desk') return false;
        if ((project.backend || 'local') === 'remote') return false;
        return typeof window !== 'undefined' && Boolean((window as { electronAPI?: unknown }).electronAPI);
    },
    LibraryPanel: BrowserLibraryPanel,
    onUninstall: async () => {
        // WebContents lifecycle is tied to agent session; no persistent data in v0.
    },
});