import type { ComposerTabDefinition, ComposerTabId } from './types';

export const ENTER_COMPOSER_DEFAULT_TAB: ComposerTabId = 'cloud';

/** Enter build: cloud + My Computer */
export const ENTER_COMPOSER_TABS: ComposerTabDefinition[] = [
    {
        id: 'cloud',
        listMode: 'main-list',
        matchProject: (p) => p.backend !== 'desktop',
        create: {
            enabled: true,
            variant: 'sandbox',
            createLabelKey: 'desk.create_cloud_project',
        },
    },
    {
        id: 'desktop',
        listMode: 'relay-devices',
        matchProject: (p) => p.backend === 'desktop',
    },
];

export function enterTabById(id: ComposerTabId): ComposerTabDefinition | undefined {
    return ENTER_COMPOSER_TABS.find((t) => t.id === id);
}