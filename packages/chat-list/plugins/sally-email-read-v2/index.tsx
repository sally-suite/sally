import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
// import SallyAvatar from 'chat-list/components/avatars/sally'
import sallyPng from 'chat-list/assets/img/sally-32.png';
// import SallyRender from 'chat-list/components/render-sally'
import CardIntroduce from 'chat-list/components/card-introduce';
import CardPrompts from 'chat-list/components/card-prompts';
import emailApi from '@api/email'
import ContextChat from 'chat-list/components/context-chat';
// import introduction from './prompt/introduction.md'
export class Sally extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  // models = ['deepseek-chat', 'gpt-4o', 'gpt-5', 'gemini-3-pro', 'claude-sonnet-4.5']
  action = "email-read";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');;
  description = "Your AI Assistant, powered by GPT or Gemini.";
  // introduce = i18n.t('doc.wellcome_message', `Hi! I'm Sally,How can I assist you today?`);
  // introduce = i18n.t('prompt:doc_introduction', "Hi! I'm Sally,How can I assist you today?");
  introduce = () => {
    return (
      <>
        <CardIntroduce />
        <CardPrompts />
      </>
    )
  };
  instruction = instruction;
  fileConfig = {
    accept: {
      text: false,
      image: false
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };
  quickReplies = () => {
    return [
      // {
      //   code: 'test',
      //   name: 'test'
      // }
    ]
  };
  onQuickReply = async () => {
    const { appendMsg } = this.context;
    // const content = await docApi.getDocumentContent();
    // const content = await docApi.getSelectedText();
    // appendMsg(this.buildChatMessage(content, 'text', '', 'assistant'));
    // console.log(content)

    const list = await emailApi.getAttachments();

    appendMsg(this.buildChatMessage(JSON.stringify(list), 'text', '', 'assistant'));

  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools = ["read_email_content", "send_email", "get_recent_email_history", "read_attachments", "create_todo_task", "get_todo_tasks", "update_todo_task", "delete_todo_task", "get_calendar_events", "create_calendar_event", "update_calendar_event", "delete_calendar_event", "create_mail_folder", "move_email", "get_mail_folders", "search_email", "search", 'create_slide'];
  agents: any[] = [];
  renderMessageContext = (context: string, items?: DataContextItem[]) => {
    return (
      <ContextChat content={context} items={items} />
    );
  };
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    return await super.onReceive(message);
  };
  // render() {
  //   return <SallyRender />
  // }
}

export default new Sally();
