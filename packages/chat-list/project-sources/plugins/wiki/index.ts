import { BookOpen } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import WikiLibraryPanel from './wiki-library-panel';
import WikiPreviewPanel from './wiki-preview-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'wiki',
        version: 1,
        labelKey: 'common.wiki',
        descriptionKey: 'desk.source_desc_wiki',
        icon: BookOpen,
        category: 'integration',
        allowMultiple: false,
        deletable: true,
    },
    isAvailableInCatalog: () => true,
    LibraryPanel: WikiLibraryPanel,
    PreviewPanel: WikiPreviewPanel,
    onUninstall: async () => {
        // Keep wiki/ directory on disk; user may re-add the source later.
    },
});