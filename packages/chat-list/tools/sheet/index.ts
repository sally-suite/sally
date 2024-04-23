
import * as chart from './chart';
import * as create from './create';
import * as filter from './filter';
import * as func from './function';
import * as translate from './translate';
import * as codeInterpreter from './coder';
import * as pythonInterpreter from './python';
import * as pivot from './pivot';

import * as common from './common'
// import * as func from './function'
import * as calculator from './calculator'
import { ITool } from 'chat-list/types/plugin';
import * as intelligent from './intelligent';
import i18n from 'chat-list/locales/i18n'
import { snakeToWords } from 'chat-list/utils';
export const toolList: any[] = [
    create, chart, func, translate, filter, pivot, calculator, intelligent, codeInterpreter, pythonInterpreter
].reduce((pre, cur) => {
    return pre.concat(cur.tools)
}, []).map((tool) => {
    return {
        displayName: i18n.t(`tool:${tool.name}`, {
            ns: 'tool',
            defaultValue: snakeToWords(tool.name)
        }),
        ...tool
    }
})

// export const toolMap = toolList.reduce((acc, tool) => {
//     if (tool.name) {
//         acc[tool.name] = tool;
//     }
//     return acc;
// }, {} as Record<string, any>);

export const tools: ITool[] = toolList;