import React from 'react';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage, QuickReplyItem } from 'chat-list/types/message';
import introduce from './prompts/introduce.md';
import sheetApi from '@api/sheet';
import { Sigma } from 'lucide-react';
import instruction from './prompts/instruction.md'
import description from './prompts/description.md'

import FormulaRender from 'chat-list/components/render-formula';
import i18n from 'chat-list/locales/i18n';
import RenderUml from 'chat-list/components/render-uml'
export class EditFunction extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('doc.agent.uml', 'UML Diagram')
  icon = Sigma;
  action = 'uml';
  shortDescription = i18n.t('doc.agent.uml.short_escription', "Help you write UML Diagram.");
  description = description;
  placeholder = 'Help me write UML Diagram.';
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
  onQuickReply = async (item: QuickReplyItem) => {
    if (item.code === 'rotate-table') {
      await sheetApi.transposeTable();
    }
  };
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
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
    return <RenderUml />
  }
}

export default new EditFunction();
