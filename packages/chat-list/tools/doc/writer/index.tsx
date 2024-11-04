import { ITool } from 'chat-list/types/plugin';
import getSelectedText from './get-selected-text';
import getDocument from './get-document-content';
import improveWriting from './improve-writing';
import getEmailHistory from './get-email-content';
import generateArticle from './generate_article';
import InsertText from './insert-text';

export const tools: ITool[] = [
  getSelectedText, getDocument, improveWriting, generateArticle, getEmailHistory, InsertText
];

export default tools;