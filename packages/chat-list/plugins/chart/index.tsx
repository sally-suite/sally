import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { search } from 'chat-list/service/chart';
import { IChatMessage } from 'chat-list/types/message';
// import prompt from './prompt.md';
import { ChatState } from 'chat-list/store/chatContext';
import CardChart from 'chat-list/components/card-chart';
import { buildEChartMessage, buildGoogleChartMessage } from './util';
import { buildChatMessage } from 'chat-list/utils/chat';
import { extractCodeFromMd } from 'chat-list/utils';
import { FunctionCall, IMessageBody } from 'chat-list/types/chat';
import ChartSelectEngine from 'chat-list/components/card-select-chart-engine';
import CardChartEchart from 'chat-list/components/card-echart';
import CardChartIntroduce from 'chat-list/components/card-chart-introduce';
import { SHEET_CHAT_CHART_ENGINE } from 'chat-list/config/chart';
import { getLocalStore } from 'chat-list/local/local';
import sheetApi from '@api/sheet';

export class CreateChart implements IChatPlugin {
  context: ChatState;
  name = 'create-chart';
  icon = 'chart-line';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = '/chart';
  description = 'Help you to create Chart.';
  introduce = () => {
    return (
      <CardChartIntroduce
        onSetChartEngine={() => {
          this.context.appendMsg(
            buildChatMessage(
              <ChartSelectEngine
                onChartEngineChange={(val, name) => {
                  this.context.appendMsg(
                    buildChatMessage(
                      `Successfully set the chart engine to \`${name}\`. Now start entering your requirements!`,
                      'text',
                      'assistant'
                    )
                  );
                }}
              />,
              'card'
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
    this.context.appendMsg({
      _id: Date.now(),
      type: 'card',
      content: (
        <CardChart
          options={{
            type: item.name,
          }}
        />
      ),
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
    // console.log('input:' + JSON.stringify(content));
    try {
      const data = extractCodeFromMd(content);
      // console.log('output:' + JSON.stringify(expression));
      if (!data) {
        return buildChatMessage(`I'm sorry, I can't deal with your request.`);
      }

      return buildChatMessage(JSON.stringify(data), 'text', 'assistant');
    } catch (err) {
      return buildChatMessage(`I'm sorry, I can't deal with your request.`);
    }
  };
  transferGoogleChart = async (functionCall: FunctionCall) => {
    try {
      const options = JSON.parse(functionCall.arguments);

      return buildChatMessage(
        <CardChart options={options} autoAdd={true} />,
        'card',
        'assistant'
      );
    } catch (err) {
      return buildChatMessage(`I'm sorry, I can't deal with your request.`);
    }
  };
  transferEChart = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    try {
      const jsCode = extractCodeFromMd(content);

      if (jsCode) {
        const sourceData = await sheetApi.getSheetDataInJson();
        return buildChatMessage(
          <CardChartEchart
            data={sourceData}
            code={jsCode}
            onError={(err) => {
              this.context.appendMsg(
                buildChatMessage(
                  `Sorry, there are some errors when excute function. \`${err.message}\``
                )
              );
              this.context.appendMsg(buildChatMessage(content));
            }}
          />,
          'card',
          'assistant'
        );
      }
      return buildChatMessage(content);
    } catch (err) {
      return buildChatMessage(content);
    }
  };
  buildByGoogleChart = async (message: IChatMessage) => {
    const { messages, functions } = await buildGoogleChartMessage(
      message.content
    );
    const result = await this.context.chat({
      messages,
      temperature: 0,
      functions,
    });
    const { function_call } = result;
    const newMsg = await this.transferGoogleChart(function_call);
    this.context.appendMsg(newMsg);
  };
  buildByECharts = async (message: IChatMessage) => {
    const messages = (await buildEChartMessage(
      message.content
    )) as IMessageBody[];
    const result = await this.context.chat({ messages, temperature: 0 });
    // const text = returned;
    const newMsg = await this.transferEChart(buildChatMessage(result.content));
    this.context.appendMsg(newMsg);
    return message;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    const engine = getLocalStore(SHEET_CHAT_CHART_ENGINE) || 'google';
    if (engine === 'google') {
      return this.buildByGoogleChart(message);
    } else {
      return this.buildByECharts(message);
    }
  };
}

export default new CreateChart();
