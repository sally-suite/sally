import * as sheetTools from './sheet';
import * as docTools from './doc';
import * as chatTools from './chat'
import { ITool } from 'chat-list/types/plugin';

export const tools = sheetTools.tools;

export default {
    "sheet": sheetTools.tools,
    "doc": docTools.tools,
    'chat': chatTools.tools,
} as { [x: string]: ITool[] }