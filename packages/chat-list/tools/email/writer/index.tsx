import { ITool } from 'chat-list/types/plugin';
import getEmailContent from './get-email-content';
import WriteEmail from './write-email';
import ReadAttachments from './read-attachments';
export const tools: ITool[] = [
  getEmailContent, WriteEmail, ReadAttachments
];

export default tools;