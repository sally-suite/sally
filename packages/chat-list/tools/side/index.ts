




import common from 'chat-list/tools/common';
import docTool from 'chat-list/tools/doc/writer'
import pythonInterpreter from 'chat-list/tools/sheet/python';
import { ITool } from 'chat-list/types/plugin';

// import * as webPage from './web-page';




export const toolList: ITool[][] = [
    common, pythonInterpreter, docTool
]

export default toolList;