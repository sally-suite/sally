
import chart from './chart';
import create from './create';
import codeInterpreter from './coder';
import pythonInterpreter from './python';
import pivot from './pivot';
import commonAll from 'chat-list/tools/common';
import common from './common'
import { ITool } from 'chat-list/types/plugin';
import intelligent from './intelligent';

export const toolList: ITool[][] = [
    common, commonAll, create, chart, pivot, intelligent, codeInterpreter, pythonInterpreter
];

export default toolList;