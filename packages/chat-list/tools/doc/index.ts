

import writer from './writer';
import review from './review';
import common from 'chat-list/tools/common';
import Coder from './coder';
import { ITool } from 'chat-list/types/plugin';
import pythonInterpreter from 'chat-list/tools/sheet/python';

/**
 * doc（Word 文档）场景的函数调用（tool）列表
 * 供 sally-doc 等插件在执行任务时调用。
 */
export const toolList: ITool[][] = [
    writer, review, common, Coder, pythonInterpreter
];

export default toolList;