import { Library } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import ZoteroLibraryPanel from './zotero-library-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'zotero',
        version: 1,
        labelKey: 'common.zotero',
        icon: Library,
        category: 'integration',
        allowMultiple: false,
        deletable: true,
    },
    isAvailableInCatalog: ({ project }) => (project.backend || 'local') !== 'remote',
    LibraryPanel: ZoteroLibraryPanel,
});