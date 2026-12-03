import type { CreateProjectVariant } from 'chat-list/components/project/create-project-dialog';
import type { IProject } from 'chat-list/types/api/user';

/** Product-wide tab ids: local / cloud / My Computer */
export type ComposerTabId = 'local' | 'cloud' | 'desktop';

export type ComposerListMode = 'main-list' | 'relay-devices';

export interface ComposerTabCreateConfig {
    enabled: boolean;
    variant: CreateProjectVariant;
    /** i18n key under base namespace */
    createLabelKey: string;
    requiresRemoteAuth?: boolean;
}

export interface ComposerTabDefinition {
    id: ComposerTabId;
    listMode: ComposerListMode;
    matchProject: (p: IProject) => boolean;
    create?: ComposerTabCreateConfig;
    /** Desk cloud tab: one dropdown section per enterprise source */
    groupByRemoteSource?: boolean;
}