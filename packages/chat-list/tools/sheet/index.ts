import * as  calculator from './calculator';
import * as chart from './chart';
import * as create from './create';
import * as filter from './filter';
// import func from './function';
import * as translate from './translate';
import * as coder from './coder'
import { ITool } from 'chat-list/types/plugin';

export const toolList: any[] = [
    calculator, chart, create, filter, translate, coder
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