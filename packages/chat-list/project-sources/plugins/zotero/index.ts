import { Library } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import ZoteroLibraryPanel from './zotero-library-panel';
import ZoteroPreviewPanel from './zotero-preview-panel';
import ZoteroCatalogConfigPanel, { isZoteroInstanceConfigReady } from './zotero-catalog-config-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'zotero',
        version: 1,
        labelKey: 'common.zotero',
        descriptionKey: 'desk.source_desc_zotero',
        icon: Library,
        category: 'integration',
        allowMultiple: false,
        deletable: true,
    },
    isAvailableInCatalog: ({ project }) => (project.backend || 'local') !== 'remote',
    ConfigPanel: ZoteroCatalogConfigPanel,
    validateConfig: (config) => (isZoteroInstanceConfigReady(config)
        ? { ok: true }
        : { ok: false, messageKey: 'desk.zotero_config_required' }),
    LibraryPanel: ZoteroLibraryPanel,
    PreviewPanel: ZoteroPreviewPanel,
    onUninstall: async () => {
        // Zotero library data stays in project; only the nav instance is removed.
    },
});