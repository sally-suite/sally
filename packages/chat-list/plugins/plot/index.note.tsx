import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import React from "react";
import instruction from './promps/instruction.md';
import PythonRender from 'chat-list/components/render-python';
// import { getSheetInfo } from "chat-list/service/sheet";
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import { initEnv, prepareFolder } from "chat-list/tools/sheet/python/util";
import CardUpload from 'chat-list/components/card-upload';
import { blobToBase64Image, resizeImg } from "chat-list/utils";
import { IMessageBody } from "chat-list/types/chat";
import { dataRangeAnalyzeMixin } from '../_mixins/sheet';
import avatarPng from 'chat-list/assets/img/plot-32.png';
import { getSheetInfo } from "chat-list/service/sheet";
/**
 * Generate python code and run it to browser to edit Excel
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('doc.agent.plot', 'Research Plots');
  icon = avatarPng;
  // model = null;
  action = "plot";
  placeholder = i18n.t('agent:plot_placeholder', "Upload Excel file and input your data analysis request");
  shortDescription = i18n.t('doc.agent.plot.short_description', "Generate python code and run it to edit data or generate charts.");
  description = description;
  instruction = instruction;
  introduce = i18n.t('agent:plot_introduction', "How can I assist you today?");
  fileConfig = {
    accept: {
      text: true,
      xlsx: true
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: true,
  };
  quickReplies = () => {
    // return [{
    //   code: 'editor',
    //   name: 'Editor'
    // }] as QuickReplyItem[];
    return [];
  };
  onQuickReply = async (quickReply: QuickReplyItem) => {
    // const context = this.context;
    // if (quickReply.code == 'editor') {
    //   context.setMode('custom');
    // }
    // const { appendMsg } = this.context;
    // await this.uploadFile();
    // const sheetInfo = await sheetApi.getSheetInfo();
    // const value = await this.getTableImage(sheetInfo);
    // this.uploadFile();
  };
  tools = ['pip_install', 'python_interpreter'];
  onReceive = async (message: IChatMessage) => {
    const { setTyping } = this.context;
    setTyping(true);
    if (!message.content) {
      return;
    }

    return await super.onReceive(message);
  };
  render = () => {
    return (
      <PythonRender />
    );
  };
}

export default new Code(dataRangeAnalyzeMixin);
