import sheetChatTmp from '../prompts/sheet-chat.md'
import { template } from 'chat-list/utils'

export const buildSheetChatPrompt = (tableData: string) => {
    return template(sheetChatTmp, {
        table: tableData
    })
}
