import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import {
  getTemplate,
  search as searchTemplate,
} from 'chat-list/service/templates';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt-v3.md';
import introduce from './prompts/introduce.md';
import CardCreate, { getColConfig, getTitles } from 'chat-list/components/card-create';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildSheetCreateMessages,
  buildTableCreateMessages,
  extractTableInfoFromMd,
  transformToFieldFormat,
} from './util';
import { IMessageBody } from 'chat-list/types/chat';
import colors from 'chat-list/data/templates/colors';
import sheet from '@api/sheet';
import { FileSpreadsheet } from 'lucide-react';
import systemPrompt from './prompts/prompt-v5.md'
import { arrayToMarkdownTable, extractJsonDataFromMd } from 'chat-list/utils';
export class CreateSheet extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Create Sheet';
  icon = FileSpreadsheet;
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = 'create';
  description = 'Create sheet by table name or data requirements';
  placeholder = 'Input the table name to create it';
  introduce = introduce;
  quickReplies = (input: string) => {
    return searchTemplate(input) as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    const fields: string[] = getTemplate(item.name);
    this.sendMsg?.(this.buildChatMessage(<CardCreate name={item.name} fields={fields} />, 'card'));
  };
  // transfer = async (input: IChatMessage) => {
  //   // GPT发送的消息，拦截，自定义一些操作
  //   const content = input.content;
  //   const info = extractTableInfoFromMd(content as string);
  //   if (!info?.columns || info?.columns.length <= 0) {
  //     return this.buildChatMessage('Sorry, no table information was detected, Your can try again or change another name.', 'text')
  //   }
  //   const fields = transformToFieldFormat(info.columns, info.options);
  //   this.sendMsg(this.buildChatMessage(<CardCreate name={info.tableName} fields={fields} />, 'card'))
  //   const titles = getTitles(fields);
  //   const options = colors[0];
  //   await sheet.initSheet(info.tableName, titles, options);
  //   const colConfig = getColConfig(fields);
  //   await sheet.setDataValidationAfterRow(1, colConfig, []);
  // };
  // showTableCard = async (info: { tableName: string, data: string[][] }) => {
  //   // const fields = transformToFieldFormat(info.columns, info.options);
  //   this.sendMsg(this.buildChatMessage(<CardCreate name={info.tableName} fields={fields} />, 'card'))
  //   const titles = getTitles(fields);
  //   const options = colors[0];
  //   await sheet.initSheet(info.tableName, titles, options);
  //   const colConfig = getColConfig(fields);
  //   await sheet.setDataValidationAfterRow(1, colConfig, []);
  // };
  onSend = (input: IChatMessage) => {
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    // analyze input content is include sheet name
    try {

      // const messages = buildTableCreateMessages(
      //   message.content as string
      // ) as IMessageBody[];
      if (this.shortTermMemory.length == 0) {
        this.shortTermMemory.push({
          role: 'system',
          content: systemPrompt
        })
      }
      this.shortTermMemory.push({
        role: 'user',
        content: message.content
      })

      const { content } = await this.context.chat({
        messages: this.shortTermMemory,
        temperature: 0.7,
      });

      this.shortTermMemory.push({
        role: 'user',
        content: content
      })

      const info = extractJsonDataFromMd(content as string);

      if (info && Array.isArray(info.data) && info.data.length > 0 && Array.isArray(info.data[0]) && info.data[0].length > 0) {
        const mark = arrayToMarkdownTable(info.data)
        this.sendTaskSuccessMsg(mark, message.from);
        // this.showTableCard(info);
        await sheet.initSheet(info.tableName, info.data[0]);
        await sheet.setValues(info.data);

      } else {
        this.sendTaskSuccessMsg(content, message.from);
      }

    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    }
    return;
  };
}

export default new CreateSheet();
