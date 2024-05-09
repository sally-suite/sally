



import { ITool } from 'chat-list/types/plugin';
import i18n from 'chat-list/locales/i18n'
import { snakeToWords } from 'chat-list/utils';
import * as common from 'chat-list/tools/common';
import * as webPage from './web-page';

export const toolList: any[] = [
    common, webPage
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
export const tools: ITool[] = toolList;