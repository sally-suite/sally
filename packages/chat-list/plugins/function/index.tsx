import React from 'react';
import { QuickReplyItemProps, toast } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { buildFunctionCreateMessages } from './util';
import { IMessageBody } from 'chat-list/types/chat';
import introduce from './prompts/introduce.md';
import CardFormula from 'chat-list/components/card-formula';
import CardFormulaInfo from 'chat-list/components/card-formula-info';
import genFormulaPrompt from './prompts/gen-formula.v1.md'
import sheetApi from '@api/sheet';
import { buildChatMessage, columnNum2letter, extractCodeFromMd, parseCellAddress } from 'chat-list/utils';
import { Sigma } from 'lucide-react';
import instruction from './prompts/instruction.md'

export class EditFunction extends ChatPluginBase implements IChatPlugin {
  name = 'Write Function';
  icon = Sigma;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'function';
  description = "Hep you write Google Sheets function";
  placeholder = 'Sum of the second column ...';
  instruction = instruction;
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
  onLoad = () => {
    this.context.appendMsg(this.buildChatMessage(
      <CardFormulaInfo onSubmit={(formInfo) => {
        const start = formInfo.dataRangeCells.split(':')[0];
        const { column, row } = parseCellAddress(start);
        const headers = formInfo.headers.split(',').map((h, i) => {
          const letter = columnNum2letter(column + i + 1)
          return `${h}<${letter}${row}>`
        }).join(' , ')
        const content = `
Here is the information about data range:

1. DATA RANGE CELLS: ${formInfo.dataRangeCells}
2. HEADER NAMES: ${headers}
3. HEADER IN DATA RANGE: ${formInfo.headerInDataRange}`;
        this.context.appendMsg(buildChatMessage(content, 'text', 'user'));
        this.context.setTyping(true);
        setTimeout(() => {
          this.context.appendMsg(buildChatMessage('OK, please enter your function requirements', 'text', 'assistant'));
        }, 500)
      }} />))
  }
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

    return this.buildChatMessage(<CardFormula expressoin={expression} content={content} />, 'card', '', 'assistant', content)
  };
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    try {
      // const messages = (await buildFunctionCreateMessages(
      //   message.content as string
      // )) as IMessageBody[];
      const { content } = await this.chat(genFormulaPrompt);
      // this.context.appendMsg(this.buildChatMessage(content));
      const newMsg = this.buildChatMessage(content)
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
