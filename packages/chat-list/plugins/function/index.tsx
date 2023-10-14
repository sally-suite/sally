import React from 'react';
import { QuickReplyItemProps, toast } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import { buildFunctionCreateMessages } from './util';
import { IMessageBody } from 'chat-list/types/chat';
import { buildChatMessage } from 'chat-list/utils/chat';
import introduce from './prompts/introduce.md';
import CardFormula from 'chat-list/components/card-formula';
import sheetApi from '@api/sheet';
import { extractCodeFromMd } from 'chat-list/utils';

export class EditFunction implements IChatPlugin {
  context: ChatState;
  name = 'write-function';
  icon = 'function';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = '/function';
  description = 'Help users write functions or formulas.';
  placeholder = 'Sum of the second column ...';
  introduce = introduce;
  quickReplies = (input: string) => {
    return [
      {
        action: '/function',
        name: 'Rotate Tale',
        code: 'rotate-table',
        icon: 'cancel',
      },
    ];
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    if (item.code === 'rotate-table') {
      toast.loading('Wait a moment...');
      await sheetApi.transposeTable();
      toast.success('Success');
    }
  };
  transfer = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    // console.log('input:' + JSON.stringify(content));
    const expression = extractCodeFromMd(content);

    return {
      _id: Date.now(),
      type: 'card',
      content: <CardFormula expressoin={expression} content={content} />,
      position: 'left',
    } as IChatMessage;
  };
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    const messages = (await buildFunctionCreateMessages(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    const newMsg = await this.transfer(buildChatMessage(content));
    this.context.appendMsg(newMsg);
    return;
  };
}

export default new EditFunction();
