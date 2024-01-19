import {
    buildFunctionModeMessages
} from './util';
import { IMessageBody } from 'chat-list/types/chat';
import {
    arrayToMarkdownTable,
    extractCodeFromMd, isTwoDimensionalArray, objectToHorizontalArray,
} from 'chat-list/utils';
import { getValues } from 'chat-list/service/sheet'
import { chat } from 'chat-list/service/message';
import instruction from './prompts/instruction.md'
import { ITool } from 'chat-list/types/plugin';

const getSheetDataByFunctionMode = async (condtion: string, sheet_name: string, sheet_number: number): Promise<string[][]> => {
    const messages = await buildFunctionModeMessages(condtion) as IMessageBody[];
    const { content } = await chat({ messages, temperature: 0 });
    const jsCode = extractCodeFromMd(content as string);
    const initFunc = (code: string) => {
        const fun = eval(`(function() {${code}; \n return handleSheetData;})`);
        return fun();
    };

    const data = await getValues(0, sheet_name, sheet_number);
    const fun = initFunc(jsCode);
    const copy = JSON.parse(JSON.stringify(data));
    const result = fun(copy);
    return result;

};
export const func = async ({ condtion, sheet_name, sheet_number }: { condtion: string, sheet_name: string, sheet_number: number }) => {
    const value = await getSheetDataByFunctionMode(condtion, sheet_name, sheet_number);
    if (isTwoDimensionalArray(value)) {
        const result = arrayToMarkdownTable(value);
        return result;
    } if (typeof value === 'object') {
        const result = arrayToMarkdownTable(objectToHorizontalArray(value));
        return result;
    } else if (typeof value === 'number') {
        return value;
    } else if (typeof value === 'string') {
        return value;
    }
    return value;
}

export default {
    type: 'function',
    name: 'calculate_by_condtion',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "condtion": {
                "type": "string",
                "description": `Data calculation condition`
            },
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
            },
            "sheet_number": {
                "type": "string",
                "description": `Sheet number`
            },
        },
        "required": ['condtion']
    },
    func
} as unknown as ITool;
