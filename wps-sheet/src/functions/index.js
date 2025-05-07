/* global clearInterval, console, CustomFunctions, setInterval */
// import { runFunction } from "chat-list/tools/sheet/python/util";
// import { render } from 'chat-list/apps/gpt-formulas'
import { flattenArray, Mutex } from 'chat-list/utils'
import { chat } from 'chat-list/service/message';

// function call interval
const INTERVAL = 1000;
const mutex = new Mutex(INTERVAL);

/**
 * Call llm model,first parameter is model name,including:gpt-3.5-turbo,gpt-4,glm-4
 * @customfunction ASK
 * @param a value or cell address
 * @param b value or cell address
 * @param others value or cell address
 * @returns content from llm model
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slask
 */
export async function ask(arg0, arg1, arg2, arg3, arg4) {
    // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
    console.log('ask')
    const args = [arg0, arg1, arg2, arg3, arg4].filter((arg) => arg !== undefined);
    try {
        await mutex.lock();
        debugger;
        let cells = flattenArray(args[0]);
        console.log('ask', cells)
        const message = cells.join('\n');
        const result = await chat({
            stream: false,
            messages: [
                {
                    role: 'user',
                    content: message,
                },
            ],
            temperature: 0.7,
        });
        console.error('ask', result)
        return result?.content;
    } catch (e:any) {
        console.error('ask', e)
        return e.message;
    } finally {
        mutex.unlock();
    }
}

