import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import {
  getTemplate,
  search as searchTemplate,
} from 'chat-list/service/templates';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt-v3.md';
import introduce from './prompts/introduce.md';
import CardCreate from 'chat-list/components/card-create';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildSheetCreateMessages,
  extractTableInfoFromMd,
  transformToFieldFormat,
} from './util';
import { IMessageBody } from 'chat-list/types/chat';
import { buildChatMessage } from 'chat-list/utils/chat';
import funcs from './prompts/functions';
export class CreateSheet implements IChatPlugin {
  context: ChatState;
  name = 'create-sheet';
  icon = 'file';
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = '/create';
  description = 'Helps users create sheet where the user provides table name or data requirements';
  placeholder = 'Input the table name to create it';
  introduce = introduce;
  quickReplies = (input: string) => {
    return searchTemplate(input) as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    const fields: string[] = getTemplate(item.name);
    this.context.appendMsg?.({
      _id: Date.now(),
      type: 'card',
      content: <CardCreate name={item.name} fields={fields} />,
      position: 'left',
    });
  };
  transfer = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    const info = extractTableInfoFromMd(content);
    if (!info?.columns || info?.columns.length <= 0) {
      return {
        _id: Date.now(),
        type: 'text',
        content:
          'Sorry, no table information was detected, Your can try again or change another name.',
        position: 'left',
      } as IChatMessage;
    }
    const fields = transformToFieldFormat(info.columns, info.options);
    return {
      _id: Date.now(),
      type: 'card',
      content: <CardCreate name={info.tableName} fields={fields} />,
      position: 'left',
    } as IChatMessage;
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    const messages = buildSheetCreateMessages(
      message.content
    ) as IMessageBody[];
    const { content } = await this.context.chat({
      messages,
      temperature: 0,
    });
    const newMsg = await this.transfer(buildChatMessage(content));
    this.context.appendMsg(newMsg);

    return;
  };
}

export default new CreateSheet();
