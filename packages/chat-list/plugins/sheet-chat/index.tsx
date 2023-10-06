import { QuickReplyItemProps } from '@chatui/core';
import { ReactNode } from 'react';
import { IChatPlugin, IModelConfig } from 'chat-list/types/plugin';
import { search as searchTemplate } from 'chat-list/service/templates';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompt.md';
import { template } from 'chat-list/utils';
import sheetApi from '@api/sheet';
import { ChatState } from 'chat-list/store/chatContext';
import { getSheetDataInMarkdown } from 'chat-list/service/sheet';
export class SheetChat implements IChatPlugin {
  context: ChatState;
  name = 'chat-with-sheet';
  icon = 'message';
  model = async (): Promise<IModelConfig> => {
    const values = await sheetApi.getValues();
    const tableData = getSheetDataInMarkdown(values);
    const msg = template(prompt, {
      table: tableData,
    });
    return {
      temperature: 0,
      prompt: msg,
    } as IModelConfig;
  };
  action = '/sheet-chat';
  description = 'Ask the sheet questions, and insight data';
  placeholder = 'Input your question';
  introduce =
    'Hi! You can chat with this Sheet, first of all can you briefly introduce this Sheet?';
  quickReplies = (input: string) => {
    // return searchTemplate(input) as QuickReplyItemProps[];
    return [] as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    return;
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  // onReceive = (message: IChatMessage) => {
  //   // 接收到GPT消息，解析消息，给回复
  //   return message;
  // };
}

export default new SheetChat();
