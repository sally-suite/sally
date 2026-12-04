import { getShareSpaBase } from 'chat-list/utils/document-url';

/** Hash-router share link for enterprise project join flow. */
export function buildProjectShareUrl(projectId: number): string {
  return `${getShareSpaBase()}/#/project/join/${projectId}`;
}
