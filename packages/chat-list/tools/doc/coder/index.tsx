import { ITool } from 'chat-list/types/plugin';
import runScript from './code-interpreter';

/**
 * doc 场景 Python/代码解释器工具
 */
export const tools: ITool[] = [
  runScript
];
export default tools;