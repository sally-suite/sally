



import { ITool } from 'chat-list/types/plugin';
import i18n from 'chat-list/locales/i18n'
import { snakeToWords } from 'chat-list/utils';
import * as search from './search';
import * as pythonInterpreter from 'chat-list/tools/sheet/python';

export const toolList: any[] = [
    search, pythonInterpreter
].reduce((pre, cur) => {
    return pre.concat(cur.tools)
}, []).map((tool) => {
    return {
        displayName: i18n.t(`tool:${tool.name}`, {
            ns: 'tool',
            defaultValue: snakeToWords(tool.name)
        }) || snakeToWords(tool.name),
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