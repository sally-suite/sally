import { ITool } from 'chat-list/types/plugin';
import getComments from './get-comments';
import replyToComments from './reply-to-comments'
import deleteComments from './delete-comments'

/**
 * Document comment/review tools for the doc scenario.
 */
export const tools: ITool[] = [
  getComments,
  replyToComments,
  deleteComments
];

export default tools;