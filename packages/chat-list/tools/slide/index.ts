

import * as translate from 'chat-list/tools/doc/translate';
import * as writer from 'chat-list/tools/doc/writer';
import * as formula from 'chat-list/tools/doc/formula';
import * as uml from 'chat-list/tools/doc/uml';
import * as common from 'chat-list/tools/common';
import * as layout from 'chat-list/tools/slide/layout'
import { ITool } from 'chat-list/types/plugin';
import * as pythonInterpreter from 'chat-list/tools/sheet/python';

import i18n from 'chat-list/locales/i18n'
import { snakeToWords } from 'chat-list/utils';

export const toolList: any[] = [
    translate, writer, formula, uml, common, layout, pythonInterpreter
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