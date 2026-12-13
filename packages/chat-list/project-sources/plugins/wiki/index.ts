import { BookOpen } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import WikiLibraryPanel from './wiki-library-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'wiki',
        version: 1,
        labelKey: 'common.wiki',
        icon: BookOpen,
        category: 'integration',
        allowMultiple: false,
        deletable: true,
    },
    isAvailableInCatalog: () => true,
    LibraryPanel: WikiLibraryPanel,
});