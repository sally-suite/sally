
import * as chart from './chart';
import * as create from './create';
import * as filter from './filter';
import * as func from './function';
import * as translate from './translate';
import * as codeInterpreter from './coder'
import * as common from './common'
// import * as func from './function'
import * as calculator from './calculator'
import { ITool } from 'chat-list/types/plugin';
import * as intelligent from './intelligent'
export const toolList: any[] = [
    create, chart, func, translate, filter, calculator, intelligent, codeInterpreter
].reduce((pre, cur) => {
    return pre.concat(cur.tools)
}, [])

// export const toolMap = toolList.reduce((acc, tool) => {
//     if (tool.name) {
//         acc[tool.name] = tool;
//     }
//     return acc;
// }, {} as Record<string, any>);

export const tools: ITool[] = toolList;