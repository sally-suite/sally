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

const getSheetDataByFunctionMode = async (input: any): Promise<string[][]> => {
  const messages = await buildFunctionModeMessages(input) as IMessageBody[];
  const { content } = await chat({ messages, temperature: 0 });
  const jsCode = extractCodeFromMd(content as string);
  const initFunc = (code: string) => {
    const fun = eval(`(function() {${code}; \n return handleSheetData;})`);
    return fun();
  };

  const data = await getValues();
  const fun = initFunc(jsCode);
  const copy = JSON.parse(JSON.stringify(data));
  const result = fun(copy);
  return result;

};
export const calculator = async (input: string) => {
  const value = await getSheetDataByFunctionMode(input);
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
}

calculator.meta = {
  name: 'calculator',
  description: instruction,
  parameters: {
    "type": "object",
    "properties": {
      "content": {
        "type": "string",
        "description": `User input message`
      },
    },
    "required": ['content']
  }
}


export default calculator;
