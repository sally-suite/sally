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
import CardCreate, { } from 'chat-list/components/card-create';
import sheet from '@api/sheet';
import { FileSpreadsheet } from 'lucide-react';
import systemPrompt from './prompts/prompt-v5.md'
import { arrayToMarkdownTable, extractJsonDataFromMd } from 'chat-list/utils';
import { parseImages } from 'chat-list/utils/image';
import CardLanguage from 'chat-list/components/card-language';
import instruction from './prompts/instruction.md'
import description from './prompts/description.md'

import { getSheetInfo } from 'chat-list/service/sheet';
import { tools } from 'chat-list/tools/sheet/create'
// import second from 'tes'

export class CreateSheet extends ChatPluginBase implements IChatPlugin {
  name = 'Create Sheet';
  icon = FileSpreadsheet;
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = 'create';
  shortDescription = "Create a data table based on table name or data requirements.";
  description = description;
  instruction = instruction;
  placeholder = 'Input the table name, table data, or data requirements to create it';
  introduce = introduce;
  fileConfig = {
    accept: {
      image: true,
      text: true,
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = (input: string) => {
    // return searchTemplate(input) as QuickReplyItemProps[];
    return [];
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
  // createTableByContent = async (content: string, from: any) => {
  //   this.context.setTyping(true);
  //   const msgs: any = [
  //     {
  //       role: 'system',
  //       content: systemPrompt
  //     },
  //     {
  //       role: 'user',
  //       content: content
  //     }
  //   ]

  //   const result = await this.context.chat({
  //     messages: msgs,
  //     temperature: 0.7,
  //   });

  //   const info = extractJsonDataFromMd(result.content as string);

  //   if (info && Array.isArray(info.data) && info.data.length > 0 && Array.isArray(info.data[0]) && info.data[0].length > 0) {
  //     const mark = arrayToMarkdownTable(info.data)
  //     await this.sendTaskSuccessMsg(mark, from);
  //     // this.showTableCard(info);
  //     await sheet.initSheet(info.tableName, info.data[0]);
  //     await sheet.setValues(info.data);

  //   } else {
  //     await this.sendTaskSuccessMsg(result.content, from);
  //   }
  // }
  tools = tools;
  injectContext = async () => {
    return await getSheetInfo()
  }
  //   createTableByMessage = async (message: IChatMessage) => {
  //     this.context.setTyping(true);
  //     const { content } = await this.chat(message.content, systemPrompt);

  //     const info = extractJsonDataFromMd(content as string);
  //     if (info && Array.isArray(info.data) && info.data.length > 0 && Array.isArray(info.data[0]) && info.data[0].length > 0) {
  //       const mark = arrayToMarkdownTable(info.data)
  //       // await this.sendTaskSuccessMsg(mark, message.from);
  //       await sheet.initSheet(info.tableName, info.data[0]);
  //       await sheet.setValues(info.data);
  //       const msg = `
  // Ok, Here is ${info.tableName} table:

  // ${mark}
  //       `
  //       return this.buildChatMessage(msg, 'text', message.from.name);
  //     } else {
  //       return this.buildChatMessage(content, 'text', message.from.name);
  //     }
  //   };
  //   onReceive = async (message: IChatMessage) => {
  //     // analyze input content is include sheet name
  //     if (message.type === 'file' || message.type === 'parts') {
  //       if (message.files.some(p => p.type.startsWith('image'))) {
  //         // message.content =
  //         const msg = this.buildChatMessage(<CardLanguage title='Select Target Language' onChange={async ({ target }) => {

  //           const result = await parseImages(message.files.filter(p => p.type.startsWith('image')), target.value);
  //           const fileContents = result.map((file: any) => {
  //             return file['content']
  //           });
  //           for (let i = 0; i < fileContents.length; i++) {
  //             const fileContent = fileContents[i];
  //             this.context.appendMsg(this.buildChatMessage(`
  // This is text extracted from an image, and the recognition might not be entirely accurate. Ensure the image is clear.
  // \`\`\`
  // ${fileContent}
  // \`\`\`
  // `
  //               , 'text'));

  //             await this.createTableByContent(fileContent, message.from);

  //           }
  //         }} />, 'card');

  //         this.context.appendMsg(msg);

  //       } else {
  //         const fileContent = message.files.map((file: File & { content: string }) => {
  //           return `
  // FILE NAME:
  // ${file.name}

  // FILE CONTENT:
  // ${file.content}
  //             `
  //         }).join('\n');
  //         await this.createTableByMessage(this.buildChatMessage(`${fileContent} \n Help me create table based on above file content`, 'text', message.from.name));
  //       }
  //     } else {
  //       return await this.createTableByMessage(message);
  //     }

  //   };
}

export default new CreateSheet();
