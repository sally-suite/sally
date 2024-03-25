
import { ITool } from 'chat-list/types/plugin';
import runScript from './python-interpreter';
import pipInstall from './pip-install'

export const tools: ITool[] = [
  runScript, pipInstall
];
