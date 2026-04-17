import { ITool } from 'chat-list/types/plugin';
// import getSelectedText from './get-selected-text';
import getComments from './get-comments';
import replyToComments from './reply-to-comments'
import deleteComments from './delete-comments'

export const tools: ITool[] = [
  getComments,
  replyToComments,
  deleteComments
];

export default tools;