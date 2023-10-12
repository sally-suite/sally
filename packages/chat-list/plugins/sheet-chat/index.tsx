import { QuickReplyItemProps } from '@chatui/core';
import { ReactNode } from 'react';
import { IChatPlugin, IModelConfig } from 'chat-list/types/plugin';
import { search as searchTemplate } from 'chat-list/service/templates';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompt.md';
import { buildChatMessage, template } from 'chat-list/utils';
import sheetApi from '@api/sheet';
import { ChatState } from 'chat-list/store/chatContext';
import { getSheetDataInMarkdown } from 'chat-list/service/sheet';
import { buildChatMessages } from 'chat-list/service/chat';
export class SheetChat implements IChatPlugin {
  context: ChatState;
  name = 'chat-with-sheet';
  icon = 'message';
  modelCache: any = null;
  model = async (): Promise<IModelConfig> => {
    if (this.modelCache) {
      return this.modelCache;
    }
    const values = await sheetApi.getValues();
    const tableData = getSheetDataInMarkdown(values);
    const msg = template(prompt, {
      table: tableData,
    });
    this.modelCache = {
      temperature: 0,
      prompt: msg,
    } as IModelConfig;
    return this.modelCache;
  };
  action = '/sheet-chat';
  description = "Answer user's questions, Help users gain insight into data";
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
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    const messages = await buildChatMessages(
      this.context.messages,
      'user',
      message.content,
      (await this.model()).prompt
    );
    const { content } = await this.context.chat({ messages, temperature: 0 });
    const newMsg = buildChatMessage(content);
    this.context.appendMsg(newMsg);
    return message;
  };
}

export default new SheetChat();
