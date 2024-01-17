import { ITool } from 'chat-list/types/plugin';
import createByName from './create-by-name'
import createByData from './create-by-data'

export const tools: ITool[] = [
  createByName,
  createByData
];