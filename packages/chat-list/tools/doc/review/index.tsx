import { ITool } from 'chat-list/types/plugin';
import getComments from './get-comments';
import replyToComments from './reply-to-comments'
import deleteComments from './delete-comments'

/**
 * doc 场景文档批注/审阅工具集
 */
export const tools: ITool[] = [
  getComments,
  replyToComments,
  deleteComments
];

export default tools;