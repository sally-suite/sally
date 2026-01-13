

import writer from './writer';
import history from './history';
import task from './task';
import common from 'chat-list/tools/common';

import { ITool } from 'chat-list/types/plugin';

export const toolList: ITool[][] = [
    writer, history, task, common
];

export default toolList;