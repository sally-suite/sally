import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin, ITool } from 'chat-list/types/plugin';
import { search } from 'chat-list/service/chart';
import { IChatMessage } from 'chat-list/types/message';
import CardChart from 'chat-list/components/card-chart';
import { FunctionCall } from 'chat-list/types/chat';
import { PieChart } from 'lucide-react';
import instruction from './promps/instruction.md'
import introduce from './promps/introduce.md'
import description from './promps/description.md'
import { tools } from 'chat-list/tools/sheet/chart'
import { getSheetInfo } from 'chat-list/service/sheet';

export class CreateChart extends ChatPluginBase implements IChatPlugin {
  name = 'Create Chart';
  icon = PieChart;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'chart';
  shortDescription = 'Create charts by user requirements.';
  description = description;
  instruction = instruction;
  placeholder = 'Help me create bar chart about...';
  introduce = introduce;
  quickReplies = (input: string) => {
    return search(input) as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    this.sendMsg(this.buildChatMessage(<CardChart
      options={{
        type: item.name,
      }}
    />, 'card'));
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools = tools;
  injectContext = async () => {
    return await getSheetInfo()
  }
  transferGoogleChart = async (functionCall: FunctionCall) => {
    try {
      const options = JSON.parse(functionCall.arguments);

      return this.buildChatMessage(
        <CardChart options={options} autoAdd={false} />,
        'card'
      );
    } catch (err) {
      return this.buildChatMessage(`Task execution failure.`);
    }
  };
}

export default new CreateChart();
