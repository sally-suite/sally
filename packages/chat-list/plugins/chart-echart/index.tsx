import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { search } from 'chat-list/service/chart';
import { IChatMessage } from 'chat-list/types/message';
// import prompt from './prompt.md';
import { ChatState } from 'chat-list/store/chatContext';
import CardChart from 'chat-list/components/card-chart';
import CardChartEchart from 'chat-list/components/card-echart';
import { buildChartMessage } from './util';
import { IMessageBody } from 'chat-list/types/chat';
import { extractCodeFromMd } from 'chat-list/utils';
import sheetApi from '@api/sheet';

import indroduce from './promps/indroduce.md';
// import returned from './promps/returned.md';
export class CreateChart extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'create-chart';
  icon = 'chart-line';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'chart';
  description = 'Help you to create Chart.';
  introduce = indroduce;
  quickReplies = (input: string) => {
    return search(input) as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    this.sendMsg({
      _id: Date.now(),
      type: 'card',
      content: <CardChart type={item.name} />,
      position: 'left',
    });
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  transfer = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    try {
      const jsCode = extractCodeFromMd(content);

      if (jsCode) {
        const sourceData = await sheetApi.getValues();

        return this.buildChatMessage(
          <CardChartEchart
            data={sourceData}
            code={jsCode}
            onError={(err) => {
              this.sendMsg(
                this.buildChatMessage(
                  `Sorry, there are some errors when excute function. \`${err.message}\``
                )
              );
              this.sendMsg(this.buildChatMessage(content));
            }}
          />,
          'card',
          'assistant'
        );
      }
      return this.buildChatMessage(content);
    } catch (err) {
      return this.buildChatMessage(content);
    }
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    const messages = (await buildChartMessage(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    // const text = returned;
    const newMsg = await this.transfer(this.buildChatMessage(content));
    this.sendMsg(newMsg);
    return message;
  };
}

export default new CreateChart();
