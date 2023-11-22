import React from 'react';
import { QuickReplyItemProps, toast } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import { buildFunctionCreateMessages } from './util';
import { IMessageBody } from 'chat-list/types/chat';
import introduce from './prompts/introduce.md';
import CardFormula from 'chat-list/components/card-formula';
import sheetApi from '@api/sheet';
import { extractCodeFromMd } from 'chat-list/utils';
import { Sigma } from 'lucide-react';

export class EditFunction extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Write Function';
  icon = Sigma;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'function';
  description = 'Write functions or formulas.';
  placeholder = 'Sum of the second column ...';
  introduce = introduce;
  quickReplies = (input: string) => {
    return [
      {
        action: '/function',
        name: 'Rotate Tale',
        code: 'rotate-table'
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
    const expression = extractCodeFromMd(content as string);

    return this.buildChatMessage(<CardFormula expressoin={expression} content={content} />, 'card')
  };
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    try {
      const messages = (await buildFunctionCreateMessages(
        message.content as string
      )) as IMessageBody[];
      const { content } = await this.context.chat({ messages, temperature: 0 });
      this.context.appendMsg(this.buildChatMessage(content));
      const newMsg = await this.transfer(this.buildChatMessage(content));
      this.sendMsg(newMsg);
      if (message.role === 'assistant') {
        this.sendTaskSuccessMsg('', message.from);
      }
      return;
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from);
    } finally {
      this.context.setTyping(false);
    }
  };
}

export default new EditFunction();
