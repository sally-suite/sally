import { ITool } from 'chat-list/types/plugin';
import getSelectedText from './get-selected-text';
import getDocument from './get-document-content';
import improveWriting from './improve-writing';

export const tools: ITool[] = [
  getSelectedText, getDocument, improveWriting
];

export default tools;