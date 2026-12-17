import { BookMarked } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import EndNoteLibraryPanel from './endnote-library-panel';
import EndNotePreviewPanel from './endnote-preview-panel';
import EndNoteCatalogConfigPanel, { isEndNoteInstanceConfigReady } from './endnote-catalog-config-panel';

registerProjectSourcePlugin({
    meta: {
        typeId: 'endnote',
        version: 1,
        labelKey: 'common.endnote',
        descriptionKey: 'desk.source_desc_endnote',
        icon: BookMarked,
        category: 'integration',
        allowMultiple: false,
        deletable: true,
    },
    isAvailableInCatalog: ({ build, project }) => (
        build === 'desk' && (project.backend || 'local') !== 'remote'
    ),
    ConfigPanel: EndNoteCatalogConfigPanel,
    validateConfig: (config) => (isEndNoteInstanceConfigReady(config)
        ? { ok: true }
        : { ok: false, messageKey: 'desk.endnote_config_required' }),
    LibraryPanel: EndNoteLibraryPanel,
    PreviewPanel: EndNotePreviewPanel,
    onUninstall: async () => {
        // Library on disk is untouched; only the project link / nav instance is removed.
    },
});