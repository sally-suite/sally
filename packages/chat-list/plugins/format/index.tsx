import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { search } from 'chat-list/service/format';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompt.md';
import FormatCreate from 'chat-list/components/card-format';
import { ChatState } from 'chat-list/store/chatContext';
export class FormatSheet extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'format-sheet';
  icon = 'plume';
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = 'format';
  description = 'Help users to beautify the sheet, including background color, font color.';
  introduce = () => {
    return <FormatCreate />;
  };
  quickReplies = (input: string) => {
    return search(input) as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    if (item.code === '/format')
      this.sendMsg?.({
        _id: Date.now(),
        type: 'card',
        content: <FormatCreate />,
        position: 'left',
      });
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return;
  };
  onReceive = (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    this.sendMsg?.(
      this.buildChatMessage(<FormatCreate />, 'card')
    );
    return message;
  };
}

export default new FormatSheet();
