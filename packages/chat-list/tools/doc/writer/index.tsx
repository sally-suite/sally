import { ITool } from 'chat-list/types/plugin';
import getSelectedText from './get-selected-text';
import getDocument from './get-document';
// import generate from './generate';

export const tools: ITool[] = [
  getSelectedText, getDocument
];
