import type { IProject } from 'chat-list/types/api/user';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';

/** Desk: scoped `backend:owner:id` URLs in the project sidebar. */
export function sidebarProjectHomePath(proj: IProject): string {
    return chatHomePathForProject(proj);
}