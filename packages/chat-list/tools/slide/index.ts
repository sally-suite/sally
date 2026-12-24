

import common from 'chat-list/tools/common';
import create from 'chat-list/tools/slide/create';
import edit from 'chat-list/tools/slide/edit';

// import pythonInterpreter from 'chat-list/tools/sheet/python';
import { ITool } from 'chat-list/types/plugin';

export const toolList: ITool[][] = [
    common, create, edit
];

export default toolList;