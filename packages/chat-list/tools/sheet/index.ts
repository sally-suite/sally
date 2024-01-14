import { ToolFunction } from 'chat-list/types/chat';
import calculator from './calculator';
import chart from './chart';
import create from './create';
import filter from './filter';
import func from './function';
import translate from './translate';
import coder from './coder'

export const toolList: any[] = [
    chart,
    create,
    filter,
    calculator,
    translate,
    func,
    coder
];

export const toolMap = toolList.reduce((acc, tool) => {
    if (tool.meta.name) {
        acc[tool.meta.name] = tool;
    }
    return acc;
}, {} as Record<string, any>);

export const tools: ToolFunction[] = toolList.map((func) => {
    return {
        type: 'function',
        function: func.meta
    }
})