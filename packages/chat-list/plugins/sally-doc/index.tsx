import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { LlmModel, } from 'chat-list/types/chat';
import React from 'react';
import docApi from '@api/doc'
import { capitalizeFirstLetter } from 'chat-list/utils';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce/index.doc'
// import introduction from './prompt/introduction.md'
export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  // model = null;
  action = "sally";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');;
  description = "Your AI Assistant, powered by GPT or Gemini.";
  // introduce = i18n.t('doc.wellcome_message', `Hi! I'm Sally,How can I assist you today?`);
  // introduce = i18n.t('prompt:doc_introduction', "Hi! I'm Sally,How can I assist you today?");
  introduce = () => {
    return <CardIntroduce />
  }
  instruction = instruction;
  fileConfig = {
    accept: {
      text: true,
      image: true,
      xlsx: false,
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = () => {
    const { plugin, plugins, platform } = this.context;
    const agents = plugin.agents.map(id => {
      return {
        id,
        name: id,
        enable: true
      }
    }).map((agent) => {
      return {
        code: agent.id,
        name: capitalizeFirstLetter(i18n.t(`doc.agent.${agent.id}` as any)),
        tip: i18n.t(`doc.agent.${agent.id}.short_escription`, agent.name)
      }
    });

    const quickReplies: QuickReplyItem[] = [

      // ...agents
    ];
    return [];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['improve_writing', 'search', 'search_images', 'create_images', 'get_document_content', 'generate_article'];
  agents: any[] = ['vision', 'uml', 'formula'];
  injectContext = async () => {
    const text = await docApi.getSelectedText();
    if (text) {
      return `CONTEXT:\n\nI have selected the text within the triple quotes :\n"""\n${text}\n"""`
    }
    return "CONTEXT:\n\nI did't selected any text in document.";
  }
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    return await super.onReceive(message)
  }
}

export default new Start();
