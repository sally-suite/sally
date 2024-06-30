import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import introduce from './promps/introduce.chat.md'
import React from "react";
import instruction from './promps/instruction.md';
import PythonRender from 'chat-list/components/render-python';
// import { tools } from 'chat-list/tools/sheet/coder';
import { getSheetInfo } from "chat-list/service/sheet";
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import { initEnv } from "chat-list/tools/sheet/python/util";
// import avatarPng from 'chat-list/assets/img/python-32.png';
import CardUpload from 'chat-list/components/card-upload'
import avatarPng from 'chat-list/assets/img/excel-32.png';
import { snakeToWords } from "chat-list/utils";
import { chatByTemplate } from "chat-list/service/message";
import understandPrompt from './promps/understand.excel.md'

/**
 * Code generation and run it in Google Apps Script
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = 'Excel'
  icon = avatarPng;
  // model = null;
  action = "excel";
  placeholder = "Tell me your tasks";
  shortDescription = i18n.t('sheet.agent.python.short_escription', "Generate python code and run it to edit data or generate charts.");
  description = description;
  instruction = instruction;
  introduce = introduce;
  fileConfig = {
    accept: {
      text: false,
      xlsx: true
    },
    maxSize: 99999999,
    maxFiles: 1,
    multiple: false
  };
  quickReplies = () => {
    // return [{
    //   code: 'editor',
    //   name: 'Editor'
    // }] as QuickReplyItem[];
    return []
  };
  onQuickReply = (quickReply: QuickReplyItem) => {
    const context = this.context;
    if (quickReply.code == 'editor') {
      context.setMode('custom');
    }
  }
  tools = ['pip_install', 'python_interpreter'];
  injectContext = async () => {
    return await getSheetInfo()
  }
  initialize = false
  // onLoad = () => {
  //   const { appendMsg } = this.context;
  //   if (!window.INPUT_EXCEL_FILE) {
  //     appendMsg(this.buildChatMessage(<CardUpload />, 'card'))
  //     return;
  //   }
  // };
  uploadFile = async () => {
    const { appendMsg } = this.context;
    return new Promise((resolve, reject) => {
      appendMsg(this.buildChatMessage(<CardUpload onUpload={(files) => {
        window.INPUT_EXCEL_FILE = files[0]
        resolve(files[0])
      }} />, 'card'))
    })
  }
  async onReceive(message: IChatMessage, options?: { stream: boolean; }): Promise<any> {
    const { showMessage } = this.context;
    const { type, files } = message;
    if (type == 'parts') {
      window.INPUT_EXCEL_FILE = files[0]
    }
    if (!window.INPUT_EXCEL_FILE) {
      await this.uploadFile();
    }
    if (!this.initialize) {
      const toolMsg = showMessage(i18n.t('python:init_env', 'Initializing Python environment.Please wait a moment.'));
      await initEnv();
      toolMsg.succeeded(i18n.t('python:init_env_success', 'Python environment initialization completed.'));
      this.initialize = true;
    }

    const { setTyping, plugins, appendMsg, updateMsg, agentTools, tools } = this.context;
    setTyping(true);
    if (this.memory.length == 0) {
      const sheetInfo = await getSheetInfo();
      if (sheetInfo) {
        this.push({ role: 'user', content: message.content })
        const newMsg = this.buildChatMessage('', 'text', message.to, 'assistant');
        let isAppend = false;
        const result = await chatByTemplate(understandPrompt, {
          input: message.content,
          sheet_info: sheetInfo,
          language: (message.content as string).substring(0, 2)
        },
          { stream: true },
          (done, result) => {
            if (!result.content) {
              return;
            }
            if (!isAppend) {
              isAppend = true;
              newMsg.content = result.content;
              appendMsg(newMsg)
            } else {
              newMsg.content = result.content;
              updateMsg(newMsg._id, newMsg);
            }
          }
        )
        this.push({ role: 'assistant', content: result.content })
        return;
      }
    }

    return await super.onReceive(message, options)
  }
  // text: string;
  // files: File[];
  // onReceive = async (message: IChatMessage) => {
  //   const { setTyping } = this.context;
  //   const { type, text, files } = message;
  //   setTyping(true);

  //   if (type == 'parts') {
  //     this.text = text;
  //     window.INPUT_EXCEL_FILE = files[0]
  //   }
  //   return super.onReceive(message)
  // };
  render = () => {
    return (
      <PythonRender />
    )
  }
}

export default new Code();
