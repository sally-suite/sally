import { ITool } from 'chat-list/types/plugin';
import getSelectedText from './get-selected-text';
import getDocument from './get-document-content';
import improveWriting from './improve-writing';
import replyEmail from './reply-email';
import generateArticle from './generate_article'

export const tools: ITool[] = [
  getSelectedText, getDocument, improveWriting, generateArticle, replyEmail
];

export default tools;