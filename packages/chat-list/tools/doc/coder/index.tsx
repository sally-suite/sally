import { ITool } from 'chat-list/types/plugin';
import runScript from './code-interpreter';

/**
 * Python / code interpreter tools for the doc scenario.
 */
export const tools: ITool[] = [
  runScript
];
export default tools;