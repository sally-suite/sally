import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import React from "react";
import instruction from './promps/instruction.md';
import PythonRender from 'chat-list/components/render-python';
// import { getSheetInfo } from "chat-list/service/sheet";
import description from './promps/description.md';
import i18n from 'chat-list/locales/i18n';
import { dataRangeAnalyzeMixin } from '../_mixins/sheet';
import avatarPng from 'chat-list/assets/img/bar-chart.png';
/**
 * Generate python code and run it to browser to edit Excel
 */
export class Code extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('sheet.agent.python', 'Python');
  icon = avatarPng;
  // model = null;
  action = "python";
  placeholder = i18n.t('agent:excel_placeholder', "Upload Excel file and input your data analysis request");
  shortDescription = i18n.t('sheet.agent.python.short_description', "Generate python code and run it to edit data or generate charts.");
  description = description;
  instruction = instruction;
  introduce = i18n.t('agent:excel_introduction', "How can I assist you today?");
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
  //tools = ['python_interpreter', 'create_slide'];
  tools: any[] = ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break', 'set_page_layout', 'create_slide', 'python_interpreter', 'insert_toc'];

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
