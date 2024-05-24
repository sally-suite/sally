

import translate from './translate';
import writer from './writer';
import formula from './formula';
import uml from './uml';
import common from 'chat-list/tools/common';
import { ITool } from 'chat-list/types/plugin';

export const toolList: ITool[][] = [
    translate, writer, formula, uml, common
]

export default toolList;