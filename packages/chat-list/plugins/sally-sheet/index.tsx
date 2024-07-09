import { ChatPluginBase, ChatState, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { IMessageBody, LlmModel } from "chat-list/types/chat";
import instruction from './promps/instruction.md'
import { getSheetInfo, getValues } from "chat-list/service/sheet";
import CardFormulaInfo from "chat-list/components/card-sheet-info";
import React from "react";
import i18n from 'chat-list/locales/i18n';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce'
import { dataRangeAnalyzeMixin } from '../_mixins/sheet';
// import { chatWithImage, chatByTemplate } from "chat-list/service/message";
// import { isEmpty, parseCellAddress, base64ToFile, template, buildChatMessage, extractCodeFromMd, snakeToWords } from "chat-list/utils";
// import screenshotPrompt from './promps/screenshot.md'
// import sheetApi from '@api/sheet';
// import understandPrompt from './promps/understand.md'
// import CardTable from 'chat-list/components/card-data-table';


// import introduce from './promps/introduce.md'
/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Sally";
  icon = sallyPng;
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  model = {
    prompt: ``,
    temperature: 0.7
  }
  action = "sally";
  placeholder = i18n.t('sheet.agent.sally.placeholder', "Chat with me Or @ agent to help you.");
  shortDescription = "";
  description = "Your AI Assistant, help you edit sheet, powered by GPT or Gemini.";
  instruction = instruction;
  // introduce = i18n.t('prompt:sheet_introduction', "Hi! I'm Sally,How can I assist you today?");
  introduce = () => {
    return <CardIntroduce />
  }
  fileConfig = {
    accept: {
      text: true,
      image: true
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 3,
    multiple: true,
  };
  quickReplies = () => {
    // const { colAgents = [], plugins } = this.context;
    // const agents = (colAgents || []).filter(agent => {
    //   if (!agent.enable) {
    //     return false;
    //   }
    //   const plg = plugins.find(p => p.action == agent.id);
    //   if (plg) {
    //     return plg.render
    //   }
    //   return true;
    // }).map((agent) => {
    //   return {
    //     code: agent.id,
    //     name: capitalizeFirstLetter(i18n.t(`sheet.agent.${agent.id}` as any)),
    //     tip: i18n.t(`sheet.agent.${agent.id}.short_escription`, '')
    //   }
    // });

    // return [
    //   // {
    //   //   code: 'setting',
    //   //   name: i18n.t('sheet.menu.data_context', 'Data Context'),
    //   //   tip: i18n.t('sheet.menu.data_context_tip', 'Show the data context of the current chat')
    //   // },
    //   ...agents
    // ]
    // return [{
    //   code: 'test',
    //   name: 'test'
    // }];
  };
  onQuickReply = async () => {
    // const { appendMsg, setDataContext, plugins, setPlugin, setMode } = this.context;
    // if (item.code === 'setting') {
    //   appendMsg?.(this.buildChatMessage(
    //     <CardFormulaInfo
    //       onSubmit={(content: string) => {
    //         console.log(content);
    //         setDataContext(content);
    //         appendMsg(buildChatMessage(content, 'text', 'user'));
    //       }}
    //     />, 'card'));
    // } else {
    //   const plg = plugins.find(p => p.action == item.code);
    //   setMode('custom');
    //   setPlugin(plg);
    // }
    // const tableInfo = await this.getTableImage();
    // console.log(tableInfo)
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  conversationMemory: IMessageBody[] = [];
  currentTask: { name: string, requirement: string };
  step = 0;

  confirmSheetInfo = async (): Promise<string> => {
    return new Promise((resolve) => {
      this.context.appendMsg(this.buildChatMessage(
        <CardFormulaInfo onSubmit={(content) => {
          resolve(content);
        }} />, 'card'))
    })
  }
  tools = ['generate_function', 'recommend_charts', 'generate_table', 'generate_pivot_table', 'complete_table', 'code_interpreter'];
  agents = ['intelligent', 'translate', 'analyst', 'vision', 'coder', 'python'];
  injectContext = async () => {
    return await getSheetInfo()
  }
  // getTableImage: () => Promise<any>;
  // analyzeDataRange: (content: string) => Promise<void>;
  // showSheetInfo: (message: IChatMessage) => void;
  onReceive = async (message: IChatMessage) => {
    const { setTyping } = this.context;
    setTyping(true);
    if (!message.content) {
      return;
    }
    if (this.memory.length == 0) {
      // check if user select data range, if not select,use gpt-4o to check data range
      await (this as any).analyzeDataRange(message.content);
      setTyping(true);
      await (this as any).showSheetInfo(message);
      return;
    }
    return await super.onReceive(message)
  }
}
export default new Main(dataRangeAnalyzeMixin);
