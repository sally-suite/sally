import { ITool } from 'chat-list/types/plugin';
import getEmailHistory from './get-email-content';
import WriteEmail from './write-email';
import ReadAttachments from './read-attachments';
export const tools: ITool[] = [
  getEmailHistory, WriteEmail, ReadAttachments
];

export default tools;