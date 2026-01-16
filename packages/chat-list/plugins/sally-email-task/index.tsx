import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
// import SallyAvatar from 'chat-list/components/avatars/sally'
import sallyPng from 'chat-list/assets/img/steps-80.png';
// import SallyRender from 'chat-list/components/render-sally'
import CardIntroduce from 'chat-list/components/card-introduce';
import CardPrompts from 'chat-list/components/card-prompts';
import emailApi from '@api/email'
import ApiTest from 'chat-list/components/api-test';
// import introduction from './prompt/introduction.md'
export class Sally extends ChatPluginBase implements IChatPlugin {
  name = 'Task';
  icon = sallyPng;
  mode = 'chat';
  action = "task";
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
      {
        code: 'read_history_email',
        name: 'Read History Email'
      },
      // {
      //   code: 'create_task',
      //   name: 'Create Task'
      // }
    ]
  };
  onQuickReply = async () => {
    const { appendMsg } = this.context;
    // const content = await docApi.getDocumentContent();
    // const content = await docApi.getSelectedText();
    // appendMsg(this.buildChatMessage(content, 'text', '', 'assistant'));
    // console.log(content)

    // const list = await emailApi.getAttachments();

    // appendMsg(this.buildChatMessage(JSON.stringify(list), 'text', '', 'assistant'));

    const result = await emailApi.getRecentEmailHistory(3, 10)
    appendMsg(this.buildChatMessage(JSON.stringify(result), 'text', '', 'assistant'));

  };
  // onSend = (input: IChatMessage) => {
  //   // 用户发送的消息，拦截，自定义一些操作
  //   return input;
  // };
  // tools: any[] = ['get_recent_email_history', 'create_todo_task'];
  tools = ["read_email_content", "write_email", "read_attachments", "get_recent_email_history", "create_todo_task", "get_todo_tasks", "update_todo_task", "delete_todo_task", "get_calendar_events", "create_calendar_event", "update_calendar_event", "delete_calendar_event", "create_images", "search", "search_papers"];
  render = () => {
    return (
      <ApiTest />
    )
  }
}

export default new Sally();
