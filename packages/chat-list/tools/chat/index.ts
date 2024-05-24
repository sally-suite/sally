



import { ITool } from 'chat-list/types/plugin';
import common from 'chat-list/tools/common';
import pythonInterpreter from 'chat-list/tools/sheet/python';

export const toolList: ITool[][] = [
    common, pythonInterpreter
]

export default toolList;