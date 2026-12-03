

import writer from './writer';
import review from './review';
import common from 'chat-list/tools/common';
import Coder from './coder';
import { ITool } from 'chat-list/types/plugin';
import pythonInterpreter from 'chat-list/tools/sheet/python';

/**
 * Function-call (tool) list for the doc (Word) scenario.
 * Used by plugins such as sally-doc when executing tasks.
 */
export const toolList: ITool[][] = [
    writer, review, common, Coder, pythonInterpreter
];

export default toolList;