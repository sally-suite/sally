import type { IProject } from 'chat-list/types/api/user';
import type { ComposerTabId } from './types';

export function tabForProject(project: IProject | null | undefined): ComposerTabId {
    if (!project) return 'cloud';
    if (project.backend === 'desktop') return 'desktop';
    return 'cloud';
}