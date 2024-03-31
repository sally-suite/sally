import { ITool } from 'chat-list/types/plugin';
import applyRomptByRow from './apply-prompt-by-row';
import chatWithData from './chat-with-data';
export const tools: ITool[] = [
  applyRomptByRow, chatWithData
];