
import * as chart from './chart';
import * as create from './create';
import * as filter from './filter';
import * as func from './function';
import * as translate from './translate';
// import * as coder from './coder'
import * as common from './common'
// import * as func from './function'
import * as calculator from './calculator'
import { ITool } from 'chat-list/types/plugin';

export const toolList: any[] = [
    common, create, chart, func, translate, filter, calculator,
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