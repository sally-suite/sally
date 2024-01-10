import { extractCodeFromMd, template } from 'chat-list/utils'
import functionEditPrompt from './prompts/v1.md'
import { chat } from 'chat-list/service/message'
import { IMessageBody } from 'chat-list/types/chat'

export const editFunction = async (input: string, code: string) => {

    const context: IMessageBody = {
        role: 'system',
        content: functionEditPrompt
    }
    const result = await chat({
        messages: [
            context,
            {
                role: 'user',
                content: `User requirement:${input}`
            }
        ],
        temperature: 0.5
    })
    return extractCodeFromMd(result.content)
}