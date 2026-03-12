import { ITool } from 'chat-list/types/plugin';
// import getSelectedText from './get-selected-text';
import getComments from './get-comments';
import replyToComments from './reply-to-comments'

export const tools: ITool[] = [
  getComments,
  replyToComments
];

export default tools;