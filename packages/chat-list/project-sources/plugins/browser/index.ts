import { Globe } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import BrowserLibraryPanel from './browser-library-panel';
import BrowserPreviewPanel from './browser-preview-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'browser',
        version: 1,
        labelKey: 'desk.agent_browser_source',
        descriptionKey: 'desk.source_desc_browser',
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
    PreviewPanel: BrowserPreviewPanel,
    onUninstall: async () => {
        // Keep project browser/ folder (history.txt) — same as wiki/ on remove.
    },
});