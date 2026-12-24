import type { IProject } from 'chat-list/types/api/user';
import { chatHomePath, chatHomePathForProject } from 'chat-list/utils/chat-project-path';

/**
 * Enterprise standalone: cloud/sandbox projects use numeric `/p/:id`.
 * Desktop relay rows keep scoped tokens (`desktop:deviceId:id`).
 */
export function sidebarProjectHomePath(proj: IProject): string {
    if (proj.backend === 'desktop' && proj.deviceId) {
        return chatHomePathForProject(proj);
    }
    return chatHomePath(proj.id);
}