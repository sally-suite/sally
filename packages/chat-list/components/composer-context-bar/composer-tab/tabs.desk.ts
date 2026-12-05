import type { ComposerTabDefinition, ComposerTabId } from './types';

export const DESK_COMPOSER_DEFAULT_TAB: ComposerTabId = 'local';

/** Desk build: local + cloud when connected. No My Computer tab in composer. */
export const DESK_COMPOSER_TAB_BY_ID: Record<ComposerTabId, ComposerTabDefinition | undefined> = {
    local: {
        id: 'local',
        listMode: 'main-list',
        matchProject: (p) => (p.backend || 'local') === 'local' && p.backend !== 'desktop',
        create: {
            enabled: true,
            variant: 'folder',
            createLabelKey: 'desk.create_local_project',
        },
    },
    cloud: {
        id: 'cloud',
        listMode: 'main-list',
        matchProject: (p) => p.backend === 'remote',
        create: {
            enabled: true,
            variant: 'sandbox',
            createLabelKey: 'desk.create_cloud_project',
            requiresRemoteAuth: true,
        },
        groupByRemoteSource: true,
    },
    desktop: undefined,
};

export function visibleDeskComposerTabs(showCloud: boolean): ComposerTabDefinition[] {
    const local = DESK_COMPOSER_TAB_BY_ID.local;
    if (!showCloud || !local) return local ? [local] : [];
    const cloud = DESK_COMPOSER_TAB_BY_ID.cloud;
    return cloud ? [local, cloud] : [local];
}