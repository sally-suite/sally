import { History } from 'lucide-react';
import { registerProjectSourcePlugin } from 'chat-list/project-sources/registry';
import ChatHistoryLibraryPanel from './chat-history-library-panel';

/**
 * Built-in per-project chat history source.
 *
 * Not exposed in the Add source catalog and never persisted as an instance:
 * the Chat row in the project nav toggles it via `/source/chat-history`, and
 * the instance is resolved synthetically in project-sources/store.ts.
 */
registerProjectSourcePlugin({
    meta: {
        typeId: 'chat-history',
        version: 1,
        labelKey: 'common.chat_history',
        descriptionKey: 'desk.source_desc_chat_history',
        icon: History,
        category: 'integration',
        allowMultiple: false,
        deletable: true,
    },
    isAvailableInCatalog: () => false,
    LibraryPanel: ChatHistoryLibraryPanel,
});
