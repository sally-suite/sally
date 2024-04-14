
import { ITool } from 'chat-list/types/plugin';
import runScript from './python-interpreter';
import pipInstall from './pip-install';
import caculator from './caculator';
import editData from './edit-data';
import createChart from './create-chart'
export const tools: ITool[] = [
  runScript, pipInstall, caculator, editData, createChart
];
