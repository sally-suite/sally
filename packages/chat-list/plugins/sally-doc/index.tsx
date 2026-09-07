import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
import CardPrompts from 'chat-list/components/card-prompts';
import CardSkills from 'chat-list/components/card-skills';

/**
 * Sally：doc（Word 文档）场景的默认主 Agent
 */
export class Sally extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  action = "sally";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');
  description = "Your AI Assistant, powered by GPT.";
  introduce = () => {
    return (
      <>
        <CardIntroduce />
        <CardPrompts />
        <CardSkills />
      </>
    )
  };
  instruction = instruction;
  fileConfig = {
    accept: {
      text: true,
      image: true,
      xlsx: false,
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };

  quickReplies = () => {
    return [];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    // 暂无快捷回复处理逻辑
  };

  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'replace_text', 'create_slide'];
  agents: any[] = ['vision', 'uml', 'formula'];
  // 收到用户消息：交由基类默认逻辑与模型对话
  onReceive = async (message: IChatMessage) => {
    const { setTyping } = this.context;
    setTyping(true);

    if (!message.content) {
      return;
    }

    return await super.onReceive(message);
  };
}

export default new Sally();
