import * as sheetTools from './sheet';
import * as docTools from './doc';
import * as chatTools from './chat'
import * as sideTools from './side'
import * as slideTools from './slide'
import { ITool } from 'chat-list/types/plugin';

export const tools = sheetTools.tools;

export default {
    "sheet": sheetTools.tools,
    "doc": docTools.tools,
    'chat': chatTools.tools,
    'side': sideTools.tools,
    "slide": slideTools.tools,
} as { [x: string]: ITool[] }