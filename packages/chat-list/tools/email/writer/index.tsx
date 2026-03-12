import { ITool } from 'chat-list/types/plugin';
import getEmailContent from './get-email-content';
import WriteEmail from './write-email';
import ReadAttachments from './read-attachments';
import SendEmail from './send-email';

export const tools: ITool[] = [
  getEmailContent, WriteEmail, ReadAttachments, SendEmail
];

export default tools;