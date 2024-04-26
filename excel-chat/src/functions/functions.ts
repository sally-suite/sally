/* global clearInterval, console, CustomFunctions, setInterval */

import { runFunction } from "chat-list/tools/sheet/python/util";
import { flattenArray, Mutex } from 'chat-list/utils'
import { chat } from 'chat-list/service/message';

// function call interval
const INTERVAL = 3000;
const mutex = new Mutex(INTERVAL);

/**
 * Call llm model,first parameter is model name,including:gpt-3.5-turbo,gpt-4,glm-4
 * @customfunction ASK
 * @param model model to use,include:gpt-3.5-turbo,gpt-4,glm-4
 * @param a value or cell address
 * @param b value or cell address
 * @param others value or cell address
 * @returns content from llm model
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slask
 */
export async function ask(model: any = 'gpt-3.5-turbo', ...args: any[]) {
    // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
    try {
        let cells = flattenArray(args[0]);
        const message = cells.join('\n');
        const result = await chat({
            stream: false,
            model: model || 'gpt-3.5-turbo',
            messages: [
                {
                    role: 'user',
                    content: message,
                },
            ],
            temperature: 0.7,
        });
        return result?.content;
    } catch (e) {
        return e.message;
    }
}

/**
 * Call GPT3.5 model
 * @customfunction GPT3
 * @param a value or cell address
 * @param b value or cell address
 * @param c value or cell address
 * @returns content from llm model
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slgpt3
 */
export async function gpt3(...args: any[]) {
    // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
    const result = await ask('gpt-3.5-turbo', ...args);
    return result;
}

/**
 * call GPT4 model
 * @customfunction GPT4
 * @param a value or cell address
 * @param b value or cell address
 * @param c value or cell address
 * @returns content from llm model
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slgpt4
 */
export function gpt4(...args: any[]) {
    // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
    return ask('gpt-4', ...args)
}


/**
 * call GLM model
 * @customfunction GLM
 * @param a value or cell address
 * @param b value or cell address
 * @param c value or cell address
 * @returns content from llm model
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slglm
 */
export function glm(...args: any[]) {
    // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
    return ask('glm-4', ...args)
}

/**
 * Run Python code in Cell 
 * @customfunction PY
 * @param code python code with main function
 * @param args values or cell address
 * @returns result
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slpy
 */
export async function py(code: string, ...args: any[]) {
    const result = await runFunction(code, "main", ...args[0])
    return result;
}


/**
 * Run Python code in Cell 
 * @customfunction PY
 * @param code python code with main function
 * @param args values or cell address
 * @returns result
 * @helpUrl https://www.sheet-chat.site/guide/custom-functions#slpy
 */
export async function add(a: number, b: number) {
    return a + b;
}