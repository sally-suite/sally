import { ITool } from 'chat-list/types/plugin';
import getSelectedText from './get-selected-text';
import getDocument from './get-document-content';
import improveWriting from './improve-writing';
import getEmailHistory from './get-email-history';
import generateArticle from './generate_article'

export const tools: ITool[] = [
  getSelectedText, getDocument, improveWriting, generateArticle, getEmailHistory
];

export default tools;