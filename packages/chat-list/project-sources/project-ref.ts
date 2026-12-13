import type { IProject } from 'chat-list/types/api/user';
import { encodeProjectRef } from 'chat-list/utils/chat-project-path';

export function projectRefFromProject(project: IProject | null | undefined): string | null {
    if (!project || typeof project.id !== 'number') return null;
    return encodeProjectRef(project);
}