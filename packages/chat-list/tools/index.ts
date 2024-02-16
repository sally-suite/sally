import * as sheetTools from './sheet';
import * as docTools from './doc';
import { DocType, ITool } from 'chat-list/types/plugin';

export const tools = sheetTools.tools;

export default {
    "sheet": sheetTools.tools,
    "doc": docTools.tools
} as { [x: string]: ITool[] }