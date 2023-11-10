import { isProd, template } from 'chat-list/utils'
import prompt from './prompts/trunslate-text-v2.md'
import promptWithFunction from './prompts/translate-with-functions.md'
import { ChatCompletionFunctions, IMessageBody } from 'chat-list/types/chat'
import getFunctions from './prompts/functions'
import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';

const languageReply: IMessageBody = {
    role: 'assistant',
    content: `Of course,Please provide the text you'd like to translate and let me know the target language.`,
}


export const buildTranslateMessages = (to: string, content: string): IMessageBody[] => {
    const context: IMessageBody = {
        role: 'system',
        content: template(prompt, { input: content, targetLanguate: to }),
    }

    if (!to) {
        return [context]
    }
    return [
        context,
        // languageReply,
        // { role: 'user', content: to },
        // { role: 'assistant', content: `Ok,Target language is ${to}.Please provide the text you'd like me to translate.` },
        // { role: 'user', content }
    ]
}


export const buildTranslateFunctionMessage = (input: string): {
    messages: IMessageBody[],
    functions: ChatCompletionFunctions[],
} => {
    const functions: ChatCompletionFunctions[] = getFunctions();
    // const prompt = template(promptWithFunction, {
    //     input,
    //     target,
    // })
    const lngs = LANGUAGE_MAP.filter(p => p.value != '').map((item) => {
        return `${item.value}:${item.text}`
    }).join('\n');
    const context: IMessageBody[] = [
        {
            role: 'system',
            content: `You are a translator and you need to call the function with the following language code and language name as parameters:\n ${lngs}`
        },
        {
            role: 'user',
            content: input
        }]

    const messages: IMessageBody[] = context;
    return {
        messages,
        functions
    }

}