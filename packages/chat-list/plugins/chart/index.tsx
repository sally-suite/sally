import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { search } from 'chat-list/service/chart';
import { IChatMessage } from 'chat-list/types/message';
// import prompt from './prompt.md';
import { ChatState } from 'chat-list/store/chatContext';
import CardChart from 'chat-list/components/card-chart';
import { buildEChartMessage, buildGoogleChartMessage } from './util';
import { extractCodeFromMd } from 'chat-list/utils';
import { FunctionCall, IMessageBody } from 'chat-list/types/chat';
import CardChartEchart from 'chat-list/components/card-echart';
import CardChartIntroduce from 'chat-list/components/card-chart-introduce';
import { SHEET_CHAT_CHART_ENGINE } from 'chat-list/config/chart';
import { getLocalStore } from 'chat-list/local/local';
import sheetApi from '@api/sheet';
import { PieChart } from 'lucide-react';
import image from 'chat-list/service/image';
import { getValues } from 'chat-list/service/sheet'

export class CreateChart extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Create Chart';
  icon = PieChart;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'chart';
  description = 'Create charts by your requirements';
  placeholder = 'Help me create bar chart about...';
  introduce = () => {
    return (
      <CardChartIntroduce
        onSetChartEngine={(name) => {
          this.sendMsg(
            this.buildChatMessage(
              `Successfully set the chart engine to \`${name}\`. Now start entering your requirements!`,
              'text'
            )
          );
        }}
      />
    );
  };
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
  transfer = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    // console.log('input:' + JSON.stringify(content));
    try {
      const data = extractCodeFromMd(content);
      // console.log('output:' + JSON.stringify(expression));
      if (!data) {
        return this.buildChatMessage(`I'm sorry, I can't deal with your request.`);
      }

      return this.buildChatMessage(JSON.stringify(data), 'text');
    } catch (err) {
      return this.buildChatMessage(`I'm sorry, I can't deal with your request.`);
    }
  };
  transferGoogleChart = async (functionCall: FunctionCall) => {
    try {
      const options = JSON.parse(functionCall.arguments);

      return this.buildChatMessage(
        <CardChart options={options} autoAdd={false} />,
        'card'
      );
    } catch (err) {
      return this.buildChatMessage(`I'm sorry, I can't deal with your request.`);
    }
  };
  transferEChart = async (input: IChatMessage, onRender: (base64: string) => void) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    try {
      const jsCode = extractCodeFromMd(content as string);

      if (jsCode) {
        const sourceData = await getValues();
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
            onRender={onRender}
          />,
          'card'
        );
      }
      return this.buildChatMessage(content);
    } catch (err) {
      return this.buildChatMessage(content);
    }
  };
  buildByGoogleChart = async (message: IChatMessage, showCard = true) => {
    const { messages, functions } = await buildGoogleChartMessage(
      message.content as string
    );
    const result = await this.context.chat({
      messages,
      temperature: 0,
      functions,
    });
    const { function_call } = result;

    if (showCard) {
      const newMsg = await this.transferGoogleChart(function_call);
      this.sendMsg(newMsg);
    }

    const {
      type = '',
      title = '',
      xAxisTitle = '',
      yAxisTitle = '',
      yAxisTitles = []
    } = JSON.parse(function_call.arguments);
    const chartImageUrl = await sheetApi.AddChart(type, title, xAxisTitle, yAxisTitle, yAxisTitles, 'false');
    return {
      title,
      chartImageUrl
    };
  };
  buildByECharts = async (message: IChatMessage) => {
    const messages = (await buildEChartMessage(
      message.content as string
    )) as IMessageBody[];
    const result = await this.context.chat({ messages, temperature: 0 });
    // const text = returned;
    const newMsg = await this.transferEChart(this.buildChatMessage(result.content), (base64) => {
      //       const url = image.set(base64);
      //       this.sendTaskSuccessMsg(`
      // ![image](${url})
      //       `, message.from);
    });
    this.sendMsg(newMsg);
    return message;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    this.context.setTyping(true);
    try {
      // message from other assistant, only use google chart 
      if (message.role === 'assistant') {
        const chartResult = await this.buildByGoogleChart(message, false);
        const url = image.set(chartResult.chartImageUrl)
        this.sendTaskSuccessMsg(`
![${chartResult.title}](${url})
        `, message.from);
        return;
      }

      const engine = getLocalStore(SHEET_CHAT_CHART_ENGINE) || 'google';
      if (engine === 'google' || engine === 'office') {
        await this.buildByGoogleChart(message);
        // const chartResult = await this.buildByGoogleChart(message);
        // const url = image.set(chartResult.chartImageUrl)
        //         this.sendTaskSuccessMsg(`
        // ![${chartResult.title}](${url})
        //         `, message.from);
      } else {
        await this.buildByECharts(message);
      }
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    }
  };
}

export default new CreateChart();
