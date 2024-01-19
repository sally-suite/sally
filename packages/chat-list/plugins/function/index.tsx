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
import description from './prompts/description.md'

import { getSheetInfo } from 'chat-list/service/sheet';
import FunctionRender from 'chat-list/components/render-function'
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
  shortDescription = "Hep you write Google Sheets function";
  description = description;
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
  // onLoad = () => {
  //   this.context.appendMsg(this.buildChatMessage(
  //     <CardFormulaInfo onSubmit={(content) => {
  //       this.memory.push({
  //         role: 'user',
  //         content
  //       })

  //       this.context.appendMsg(buildChatMessage(content, 'text', 'user'));
  //       this.context.setTyping(true);
  //       setTimeout(() => {
  //         const con = 'OK, please enter your function requirements';
  //         this.memory.push({
  //           role: 'assistant',
  //           content: con
  //         })
  //         this.context.appendMsg(buildChatMessage(con, 'text', 'assistant'));
  //       }, 500)
  //     }} />, 'card'))
  // }
  // injectContext = async (): Promise<string> => {
  //   return new Promise((resolve, reject) => {
  //     this.context.appendMsg(this.buildChatMessage(
  //       <CardFormulaInfo onSubmit={(content) => {
  //         resolve(content);
  //       }} />, 'card'))
  //   })
  // }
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
  injectContext = async () => {
    return await getSheetInfo()
  }
  // onReceive = async (message: IChatMessage) => {
  //   // 接收到GPT消息，解析消息，给回复
  //   // const messages = (await buildFunctionCreateMessages(
  //   //   message.content as string
  //   // )) as IMessageBody[];
  //   const { content } = await this.chat(message.content, genFormulaPrompt);
  //   // this.context.appendMsg(this.buildChatMessage(content));
  //   const newMsg = this.buildChatMessage(content, 'text', message.from?.name)
  //   return newMsg;

  // };
  render = () => {
    return <FunctionRender />
  }
}

export default new EditFunction();
