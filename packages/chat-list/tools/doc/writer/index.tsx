import { ITool } from 'chat-list/types/plugin';
import getSelectedText from './get-selected-text';
import generate from './generate';

export const tools: ITool[] = [
  getSelectedText, generate
];
