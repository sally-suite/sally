import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildFunctionModeMessages, buildHightlightFunctionMessage
} from './util';
import sheetApi from '@api/sheet';
import { IMessageBody } from 'chat-list/types/chat';
import {
  arrayToMarkdownTable,
  extractCodeFromMd,
} from 'chat-list/utils';
import { getLocalStore } from 'chat-list/local/local';
import { Calculator, Filter } from 'lucide-react';
import CardFilter from '../../components/card-filter';
import { colors } from 'chat-list/data/templates/colors'
import React from 'react';

export class EditSheet extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Filter';
  icon = Filter;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'filter';
  description = 'Filter the current Sheet data by conditions and highlight them or Clean up filtered results and highlighting.';
  placeholder = 'Tell me about your filter conditions.';
  fromLeader = false;
  introduce = `Hi, I can help you filter the current dataset by condition and highlight them, or Clean up filtered results and highlighting.`;
  quickReplies = (input: string) => {
    return [
      {
        name: 'Clean',
        code: 'clean-filter',
      }
    ];
  };
  onQuickReply = async (item: QuickReplyItemProps): Promise<any> => {
    if (item.code === 'clean-filter') {
      await sheetApi.clearHighlightRows();
    }
    return [];
  };
  getSheetDataByFunctionMode = async (input: any, sampleData: string[][]): Promise<{ row: number, data: any[] }[]> => {
    const messages = (await buildFunctionModeMessages(input, sampleData)) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    const jsCode = extractCodeFromMd(content as string);
    const initFunc = (code: string) => {
      const fun = eval(`(function() {${code}; \n return filterSheetData;})`);
      return fun();
    };

    const data = await sheetApi.getValues();
    const fun = initFunc(jsCode);
    const copy = JSON.parse(JSON.stringify(data));
    const result = fun(copy);
    return result;

  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  getConditionAndColor = async (content: string) => {
    const msgs = await buildHightlightFunctionMessage(content)
    const { function_call } = await this.context.chat({ ...msgs, temperature: 0 });
    if (function_call.name === 'highlightRowsWithColor') {
      const args = JSON.parse(function_call.arguments);
      const {
        condition,
        color,
      } = args;
      return {
        condition, color
      }
    } else if (function_call.name === 'clearHighlightRows') {
      await sheetApi.clearHighlightRows();
    }

  };
  hightlightRowsByColor = async (rows: { row: number, data: any[] }[], color: string) => {
    const rowNums = rows.map(p => p.row);
    await sheetApi.highlightRowsWithColor(rowNums, color);
  }
  buildMarkdownTable = async (rows: { row: number, data: any[] }[], sampleData: string[][]) => {
    const records = rows.map(p => p.data);
    const headers = [sampleData[0]];
    const mark = arrayToMarkdownTable(headers.concat(records));
    return `
    Filter result is

${mark}
`;
  }
  showFilterCard = async (rows: { row: number, data: any[] }[], color: string) => {
    this.context.appendMsg(this.buildChatMessage(<CardFilter rows={rows} color={color} />, 'card'));
  };
  shortTermMemory: IMessageBody[] = [];
  sampleData: string[][] = [];
  colors = colors;
  colorIndex = 0;
  getColor = () => {
    const color = this.colors[this.colorIndex];
    this.colorIndex = (this.colorIndex + 1) % this.colors.length;
    return color;
  };
  onReceive = async (message: IChatMessage) => {
    this.context.setTyping(true);
    try {
      this.sampleData = await sheetApi.getValues(3);
      const { messages, functions } = await buildHightlightFunctionMessage(message.content)
      const { content, function_call } = await this.context.chat({ messages, functions, temperature: 0 });
      if (function_call) {
        if (function_call.name === 'highlightRowsWithColor') {
          const args = JSON.parse(function_call.arguments);
          const {
            condition,
          } = args;
          const rows = await this.getSheetDataByFunctionMode(condition, this.sampleData);
          if (rows.length <= 0) {
            return this.sendTaskSuccessMsg(`Filter result is empty.`, message.from);
          }
          const color = this.getColor();
          await this.hightlightRowsByColor(rows, color);
          const result = await this.buildMarkdownTable(rows, this.sampleData);
          this.sendTaskSuccessMsg(result, message.from);
          this.showFilterCard(rows, color);
        } else if (function_call.name === 'clearHighlightRows') {
          await sheetApi.clearHighlightRows();
        }
      } else {
        this.sendMsg(this.buildChatMessage(content, 'text', message?.from?.name))
      }
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    } finally {
      this.context.setTyping(false);
    }
    return;
  };
}

export default new EditSheet();
