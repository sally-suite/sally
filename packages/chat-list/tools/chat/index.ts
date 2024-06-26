



import { ITool } from 'chat-list/types/plugin';
import common from 'chat-list/tools/common';
import pythonInterpreter from 'chat-list/tools/sheet/python';
import indicatorTool from 'chat-list/tools/stock/indicators'
import docTool from 'chat-list/tools/doc/writer';

export const toolList: ITool[][] = [
    common, pythonInterpreter, docTool, indicatorTool
]

export default toolList;