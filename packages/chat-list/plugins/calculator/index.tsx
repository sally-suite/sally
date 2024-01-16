import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildFunctionModeMessages
} from './util';
import sheetApi from '@api/sheet';
import { IMessageBody } from 'chat-list/types/chat';
import {
  arrayToMarkdownTable,
  extractCodeFromMd, isTwoDimensionalArray, objectToHorizontalArray,
} from 'chat-list/utils';
import { getLocalStore } from 'chat-list/local/local';
import { Calculator } from 'lucide-react';
import { getValues } from 'chat-list/service/sheet'
import instruction from './prompts/instruction.md'
// import returnFuncion from './prompts/return.md';

const mode = getLocalStore('sheet-chat-edit-mode') || 'auto';

export class EditSheet extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Calculator';
  icon = Calculator;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'calculator';
  description = 'Calculations based on current spreadsheets, or on exact conditions.';
  instruction = instruction;
  placeholder = 'Tell me about your data calculation needs.';
  fromLeader = false;
  introduce = 'Hi, I am the calculator. I can help you with data calculation based on your dataset.';
  quickReplies = (input: string) => {
    return [];
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    return [];
  };
  getSheetDataByFunctionMode = async (message: any): Promise<string[][]> => {
    const prompt = (await buildFunctionModeMessages(
      message.content
    ));
    const { content } = await this.chat(message.content, prompt)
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
  onSend = (input: IChatMessage) => {
    return input;
  };
  shortTermMemory: IMessageBody[] = [];
  onReceive = async (message: IChatMessage) => {
    const value = await this.getSheetDataByFunctionMode(message);
    let result = '';
    if (isTwoDimensionalArray(value)) {
      result = arrayToMarkdownTable(value);
      return result;
    } if (typeof value === 'object') {
      result = arrayToMarkdownTable(objectToHorizontalArray(value));
      result;
    } else if (typeof value === 'number') {
      result = value;
    } else if (typeof value === 'string') {
      result = value;
    }
    return this.buildChatMessage(result, 'text', message.from.name)
  };
}

export default new EditSheet();
